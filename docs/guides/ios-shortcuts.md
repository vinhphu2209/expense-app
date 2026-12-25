# iPhone Shortcuts

## Goal

Log an expense with a tap, Siri or a double tap on the back of the iPhone, without opening the app.

> **Status:** written from the documentation of Shortcuts and tested with the API only. The steps still have to be confirmed on Phú's iPhone (#43). Action names are the English ones; with an iPhone in Vietnamese, search for the translated name.

## Prerequisites

- App version 0.3.0 or newer on the address that you use.
- The app address, without a `/` at the end, for example `https://<app>.vercel.app`.

## 1. Create a token

1. In the app: **Thêm → Cài đặt → Ghi chi từ Phím tắt iPhone → Tạo mã kết nối → Tạo mã**.
2. Tap **Chép mã**. The token is shown once; a lost one is replaced by a new one.

Anyone who has the token can add expenses to your app. Don't share the Shortcut with the token in it. **Thu hồi** in the same place stops a token at once.

## 2. Build the Shortcut "Ghi chi"

In the Shortcuts app, tap **+** and add these actions in this order (Apple explains the web request in [Request your first API](https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/ios)):

| # | Action | Settings |
| --- | --- | --- |
| 1 | **Ask for Input** | Type: Text. Question: `Bao nhiêu?` |
| 2 | **List** | One line per envelope that you use often, with the same names as in the app, for example `Food & Groceries` and `Transport` |
| 3 | **Choose from List** | The list of step 2 |
| 4 | **Random Number** | Between `1` and `999999999999` |
| 5 | **Get Contents of URL** | See below |
| 6 | **Get Dictionary Value** | Value for the key `message` in *Contents of URL* |
| 7 | **Show Notification** | *Dictionary Value* |

Step 5, after tapping the arrow to show more:

- URL: `https://<app>.vercel.app/api/ingest`
- Method: **POST**
- Headers: key `Authorization`, value `Bearer`, a space, then the token
- Request Body: **JSON**, with these fields of type *Text*:

| Key | Value |
| --- | --- |
| `clientId` | *Random Number* (step 4) |
| `amount` | *Provided Input* (step 1) |
| `envelope` | *Chosen Item* (step 3) |

Optional fields are `note`, `account` and `occurredAt` ([API](../architecture/api.md)).

Type the amount like in the app: `45k`, `45000` or `1tr2`. A name that the app does not know is saved too: the expense then waits in **Giao dịch** until you choose an envelope.

## 3. Start it

- **Siri:** say the name of the Shortcut.
- **Home Screen:** in the details of the Shortcut, **Add to Home Screen**.
- **Back Tap:** Settings → Accessibility → Touch → Back Tap → Double Tap → the Shortcut.

## 4. Optional: ask after paying with MoMo

Add an automation to "Ghi chi" with the trigger **App**, the app MoMo, and the moment the app is closed. Let it run without asking first. Where these settings are depends on the iOS version: see [Add automations](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios).

It asks every time MoMo is closed, also when nothing was paid: tap Cancel then.

## 5. Without a token: open the app with the fields filled in

A Shortcut with the single action **Open URLs** and `https://<app>.vercel.app/?amount=45k&note=lunch` opens the Quick-add screen filled in; nothing is saved until you tap **Lưu**. Links open in Safari, not in the installed app, so you may have to sign in there once.

## Troubleshooting

| Problem | Cause and fix |
| --- | --- |
| "Mã kết nối không đúng hoặc đã bị thu hồi" | The header must be `Bearer`, one space and the token. Create a new token if it was revoked |
| "Số tiền chưa đúng" | Amounts below 1,000 đồng are refused: type `45k`, not `45` |
| "Tháng này đã đóng" | Reopen the month in the app first |
| No notification, or a page of text | The address is wrong, or it ends with `/`. It must end with `/api/ingest` |
| Not sure whether it was saved | Look in **Giao dịch** before running it again: every run is a new expense |
