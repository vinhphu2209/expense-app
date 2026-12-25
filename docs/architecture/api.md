# HTTP API

> Related: [ADR-0023](../adr/0023-api-tokens-checked-in-the-database.md) · [files & folders §3.3](../conventions/files-and-folders.md#33-route-handler-http-api)

One endpoint, for iOS Shortcuts. The app itself uses server actions, not this API.

## 1. Authentication

Send `Authorization: Bearer <token>`. Create and revoke tokens in the app: Thêm → Cài đặt → Ghi chi từ Phím tắt iPhone. A token can list the names of envelopes and accounts and add expenses. It cannot read, change or delete transactions.

## 2. `POST /api/ingest`

Saves one expense. The body is JSON; an empty text means that the field is missing.

| Field | Required | Value |
| --- | --- | --- |
| `clientId` | yes | Any text up to 200 characters, different for every expense, such as a large random number. The same one sent twice saves one row, even when the envelope or note differs. Don't use a time without seconds: two equal expenses in the same minute would become one |
| `amount` | yes | `45000`, `"45k"`, `"1tr2"`; at least 1,000 đồng, because `45` is usually a slip for `45k` |
| `envelope` | no | Name or alias, upper or lower case. Without a known one the expense is *pending*: it waits for an envelope in the app, counts in no budget, and blocks the month close |
| `account` | no | Name; the default account when missing. An unknown one is an error |
| `note` | no | Up to 200 characters. A pending expense without a note keeps the unknown envelope name here |
| `occurredAt` | no | ISO 8601 with an offset; now when missing |

Answer `200`:

```json
{
  "status": "saved",
  "amount": 45000,
  "envelope": "Food & Groceries",
  "account": "MoMo",
  "message": "Đã lưu 45.000đ vào Food & Groceries"
}
```

`status` is `saved` or `pending`. `message` is Vietnamese, ready to be shown by the Shortcut, also in errors. It does not warn about an envelope that is nearly used up; the app does that only for expenses entered in Quick-add.

## 3. `GET /api/ingest`

Names for the lists in a Shortcut, in the order of the app: `{ "envelopes": ["…"], "accounts": ["…"] }`.

## 4. Errors

The body is `{ "error": { "code": "…", "message": "…" }, "message": "…" }`. Both messages are the same: a Shortcut reads `message` in every answer.

| Status | Code | When |
| --- | --- | --- |
| 400 | `invalid_input` | The body is not JSON, or a field is missing or wrong |
| 401 | `unauthenticated` | The token is missing, wrong or revoked |
| 409 | `already_saved` | The `clientId` was used for another amount, or that expense was deleted |
| 409 | `month_already_closed` | The month of `occurredAt` is closed |
| 422 | `not_found` | There is no active account with this name, or no default account |
| 500 | `unexpected` | Anything else. Sending the same request again is safe |
