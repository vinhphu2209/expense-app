import { formatVnd, type MonthKey, type MonthSummary, type Vnd } from "@/lib/domain";

import { monthLabel } from "../shared/month-label";
import {
  budgetVerdict,
  fundText,
  keptLabel,
  type MonthStatus,
  savingsVerdict,
  signedVnd,
} from "./summary-text";

export type SummaryExpense = { id: string; amount: Vnd; title: string; detail: string };

export type SummaryImageInput = {
  month: MonthKey;
  status: MonthStatus;
  summary: MonthSummary;
  expenses: SummaryExpense[];
  notes: string[];
};

const WIDTH = 540;
const PADDING = 32;
const INNER = WIDTH - 2 * PADDING;
/** 1080 pixels wide: sharp on a phone and still a small file. */
const SCALE = 2;

// The image is always light, whatever the theme of the phone that makes or shows it.
const INK = "#171717";
const MUTED = "#6b6b6b";
const LINE = "#e5e5e5";
const GOOD = "#059669";
const BAD = "#dc2626";

type Style = { size: number; weight?: number; color?: string };
/** A part of the image: its height, and how to draw it from `y` down. */
type Block = { height: number; draw: (y: number) => void };

/**
 * Draws the summary for sharing. It runs on the device, so nobody else sees the numbers, and without
 * waiting for anything, because Safari only opens the share sheet right after a tap.
 */
export function drawSummary(input: SummaryImageInput, fontFamily: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Canvas is not available");
  const ctx = context;

  const setStyle = ({ size, weight = 400, color = INK }: Style) => {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    ctx.fillStyle = color;
  };

  function wrap(text: string, style: Style, width: number): string[] {
    setStyle(style);
    const lines: string[] = [];
    let current = "";
    for (const word of text.split(" ")) {
      const next = current === "" ? word : `${current} ${word}`;
      if (current !== "" && ctx.measureText(next).width > width) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    return [...lines, current];
  }

  function fit(text: string, width: number): string {
    if (ctx.measureText(text).width <= width) return text;
    const letters = [...text];
    while (letters.length > 0 && ctx.measureText(`${letters.join("")}…`).width > width) {
      letters.pop();
    }
    return `${letters.join("").trimEnd()}…`;
  }

  const gap = (height: number): Block => ({ height, draw: () => undefined });

  function paragraph(text: string, style: Style, indent = 0): Block {
    const lines = wrap(text, style, INNER - indent);
    const lineHeight = Math.round(style.size * 1.4);
    return {
      height: lines.length * lineHeight,
      draw: (y) => {
        setStyle(style);
        lines.forEach((line, index) => {
          ctx.fillText(line, PADDING + indent, y + index * lineHeight + style.size);
        });
      },
    };
  }

  /** Text on the left, cut off when it is too long, and an amount on the right. */
  function pair(left: string, right: string, leftStyle: Style, rightStyle: Style): Block {
    return {
      height: Math.round(Math.max(leftStyle.size, rightStyle.size) * 1.4),
      draw: (y) => {
        const base = y + Math.max(leftStyle.size, rightStyle.size);
        setStyle(rightStyle);
        const width = ctx.measureText(right).width;
        ctx.fillText(right, WIDTH - PADDING - width, base);
        setStyle(leftStyle);
        ctx.fillText(fit(left, INNER - width - 16), PADDING, base);
      },
    };
  }

  function bar(percent: number): Block {
    const draw = (color: string, width: number, y: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(PADDING, y, width, 6, 3);
      ctx.fill();
    };
    return {
      height: 6,
      draw: (y) => {
        draw(LINE, INNER, y);
        if (percent > 0) draw(GOOD, Math.max(6, (INNER * Math.min(percent, 100)) / 100), y);
      },
    };
  }

  function verdict({ isGood, text }: { isGood: boolean; text: string }): Block {
    const body = paragraph(text, { size: 17, weight: 500 }, 28);
    return {
      height: body.height + 6,
      draw: (y) => {
        // A sign as well as a colour.
        setStyle({ size: 18, weight: 700, color: isGood ? GOOD : BAD });
        ctx.fillText(isGood ? "✓" : "!", PADDING + (isGood ? 0 : 5), y + 17);
        body.draw(y);
      },
    };
  }

  const heading = (text: string): Block[] => [
    gap(24),
    {
      height: 20,
      draw: (y) => {
        ctx.fillStyle = LINE;
        ctx.fillRect(PADDING, y, INNER, 1);
      },
    },
    paragraph(text, { size: 15, weight: 600, color: MUTED }),
    gap(8),
  ];

  const row = (title: string, detail: string, amount: string, color = INK): Block[] => [
    pair(title, amount, { size: 17, weight: 500 }, { size: 17, weight: 600, color }),
    paragraph(detail, { size: 14, color: MUTED }),
    gap(10),
  ];

  const { month, status, summary, expenses, notes } = input;
  const { savings } = summary;
  const verdicts = [budgetVerdict(summary, status), savingsVerdict(summary, status)].filter(
    (v) => v !== null,
  );

  const blocks: Block[] = [
    gap(PADDING),
    paragraph("Tổng kết chi tiêu", { size: 16, color: MUTED }),
    paragraph(monthLabel(month), { size: 30, weight: 700 }),
    gap(16),
    ...(savings === null
      ? []
      : [
          paragraph(keptLabel(status), { size: 15, color: MUTED }),
          paragraph(formatVnd(savings.kept), {
            size: 34,
            weight: 700,
            color: savings.kept < 0 ? BAD : INK,
          }),
          paragraph(`${savings.pct}% thu nhập · Dự tính ${formatVnd(savings.planned)}`, {
            size: 15,
            color: MUTED,
          }),
          gap(14),
          pair(
            "Thu nhập",
            formatVnd(summary.income),
            { size: 17, color: MUTED },
            { size: 17, weight: 600 },
          ),
        ]),
    pair("Đã chi", formatVnd(summary.spent), { size: 17, color: MUTED }, { size: 17, weight: 600 }),
    gap(14),
    ...verdicts.map(verdict),
    ...notes.map((note) => paragraph(note, { size: 14, color: MUTED })),
  ];

  if (summary.spending.length > 0) {
    blocks.push(...heading("Tiền đi đâu"));
    for (const { envelope, spent, share } of summary.spending) {
      blocks.push(
        pair(
          envelope.name,
          `${formatVnd(spent)} · ${share}%`,
          { size: 17, weight: 500 },
          { size: 17, weight: 600 },
        ),
        gap(4),
        bar(share),
        gap(12),
      );
    }
  }
  if (summary.overBudget.length > 0) {
    blocks.push(...heading("Vượt ngân sách"));
    for (const { envelope, planned, spent, over } of summary.overBudget) {
      const detail = `Chi ${formatVnd(spent)} / ${formatVnd(planned)}`;
      blocks.push(...row(envelope.name, detail, signedVnd(over), BAD));
    }
  }
  if (expenses.length > 0) {
    blocks.push(...heading("Khoản chi lớn nhất"));
    for (const { title, detail, amount } of expenses) {
      blocks.push(...row(title, detail, formatVnd(amount)));
    }
  }
  if (summary.funds.length > 0) {
    blocks.push(...heading("Số dư quỹ"));
    for (const fund of summary.funds) {
      const color = fund.balance < 0 ? BAD : INK;
      blocks.push(
        ...row(fund.envelope.name, fundText(fund, status), formatVnd(fund.balance), color),
      );
    }
  }
  blocks.push(gap(PADDING - 10));

  // Setting the size clears the canvas and its settings, so it comes before drawing.
  canvas.width = WIDTH * SCALE;
  canvas.height = blocks.reduce((sum, block) => sum + block.height, 0) * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, canvas.height);
  let y = 0;
  for (const block of blocks) {
    block.draw(y);
    y += block.height;
  }
  return canvas;
}
