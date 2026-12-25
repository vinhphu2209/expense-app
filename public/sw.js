// Service worker: opens the Quick-add page without a connection (ADR-0024). It keeps one page, "/",
// with the files that this page needs. Everything else goes to the network as if it did not exist.
// Entries are not its business: they are kept and sent by src/lib/offline/queue.ts.

const HOME_CACHE = "home-v1"; // Same name in src/components/pwa/forget-home.tsx.
const FILES_CACHE = "files-v1";
const HOME = "/";
const OFFLINE_PAGE = "/offline.html";
const SLOW_MS = 5_000;

/** Increased when the user signs out: a page that is still being kept then is not kept. */
let signOuts = 0;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(FILES_CACHE)
      .then((cache) => cache.add(OFFLINE_PAGE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name !== HOME_CACHE && name !== FILES_CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// The app opened without a page load that went through this worker, such as after signing in.
self.addEventListener("message", (event) => {
  const { type, userId } = event.data ?? {};
  if (type === "forget-home") event.waitUntil(forgetHome());
  if (type === "keep-home") event.waitUntil(keepHomeOf(userId).catch(() => undefined));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(openPage(event, url));
  } else if (url.pathname.startsWith("/_next/static/")) {
    // Their names change with their content, so a kept file is never outdated.
    event.respondWith(findFile(url.pathname).then((file) => file ?? fetch(request)));
  }
});

async function forgetHome() {
  signOuts += 1;
  await caches.delete(HOME_CACHE);
}

async function keepHomeOf(userId) {
  const before = signOuts;
  const kept = await findHome();
  // The page names its user, so the page of the user before is replaced.
  if (kept && (await kept.text()).includes(userId)) return;
  const response = await fetch(HOME, { credentials: "same-origin" });
  if (!response.redirected) await keepHome(response, before);
}

async function openPage(event, url) {
  const isHome = url.pathname === HOME;
  const before = signOuts;
  const network = fetch(event.request);
  if (isHome) {
    event.waitUntil(
      network
        .then(async (response) => {
          // Signed out: the proxy sends the visitor to the login page.
          if (response.type === "opaqueredirect") await forgetHome();
          // Not a link that fills in an entry: that would come back at every offline start.
          else if (url.search === "") await keepHome(response.clone(), before);
        })
        .catch(() => undefined),
    );
  }

  const kept = isHome ? await findHome() : undefined;
  try {
    const response = await (kept ? Promise.race([network, tooSlow()]) : network);
    return kept && response.status >= 500 ? kept : response;
  } catch {
    return kept ?? (await findFile(OFFLINE_PAGE)) ?? Response.error();
  }
}

let keeping = Promise.resolve();

/** One at a time, because the end of a run deletes the files that its page does not need. */
function keepHome(response, before) {
  const run = keeping.catch(() => undefined).then(() => storeHome(response, before));
  keeping = run;
  return run;
}

/** Keeps the page only together with all its files; otherwise the earlier version stays. */
async function storeHome(response, before) {
  if (!response.ok) return;
  const html = await response.text();
  // An error or a loading screen also comes with status 200.
  if (!html.includes("data-quick-add")) return;

  const files = await caches.open(FILES_CACHE);
  const paths = [...new Set([OFFLINE_PAGE, ...pathsIn(html)])];
  await Promise.all(paths.map((path) => keepFile(files, path)));
  const styles = paths.filter((path) => path.endsWith(".css"));
  const inStyles = (await Promise.all(styles.map((path) => pathsInStyle(files, path)))).flat();
  await Promise.all(inStyles.map((path) => keepFile(files, path)));

  if (signOuts !== before) return;
  const home = await caches.open(HOME_CACHE);
  await home.put(HOME, new Response(html, { headers: headersOf(response) }));

  const needed = new Set([...paths, ...inStyles]);
  for (const request of await files.keys()) {
    if (!needed.has(new URL(request.url).pathname)) await files.delete(request);
  }
}

/** Rejects when the file cannot be loaded. */
async function keepFile(files, path) {
  if (!(await files.match(path))) await files.add(path);
}

async function pathsInStyle(files, path) {
  const text = await (await files.match(path)).text();
  return [...text.matchAll(/url\(["']?([^"')]+)["']?\)/g)]
    .map(([, name]) => name)
    .filter((name) => !name.startsWith("data:"))
    .map((name) => new URL(name, new URL(path, self.location.origin)).pathname);
}

/** Scripts, styles and fonts that the page names, in its tags and in the data for React. */
function pathsIn(html) {
  return [...html.matchAll(/\/_next\/static\/[^"'\\?&<>\s]+\.\w+/g)].map(([path]) => path);
}

function headersOf(response) {
  return { "Content-Type": response.headers.get("Content-Type") ?? "text/html; charset=utf-8" };
}

async function findHome() {
  return (await caches.open(HOME_CACHE)).match(HOME);
}

async function findFile(path) {
  return (await caches.open(FILES_CACHE)).match(path);
}

function tooSlow() {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error("The network is too slow")), SLOW_MS);
  });
}
