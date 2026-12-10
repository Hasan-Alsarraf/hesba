# User guide

## Getting started and installing

Hesba splits shared expenses equally between the members of a group, such as a trip or a get-together. It works offline and keeps your data on your device.

**Easiest:** tap **Install the app** on the home page, or in **Settings** under **App**. On Android and computers the install dialog opens directly; on iPhone the steps are shown with pictures. In detail:

### On iPhone (Safari)
1. Open the app link in **Safari** (not another browser).
2. Tap the **Share** button at the bottom of the screen.
3. Choose **Add to Home Screen**, then **Add**.
4. Open Hesba from its icon on the Home Screen; it runs full screen like an app.

### On Android (Chrome)
1. Open the app link in **Chrome**.
2. Tap **Install the app** in Hesba, or open the browser menu (the three dots) and choose **Install app**.
3. Tap **Install**: the Hesba icon appears with your apps.

### On Windows (Edge or Chrome)
1. Open the app link in **Edge**.
2. Click the **Install app** icon in the address bar, or open the menu, then **Apps**, then **Install this site as an app**.
3. Click **Install**. Hesba appears in the Start menu and on the desktop.

After the first visit the app works even without internet.

### Sharing the app with friends
In **Settings**, under **App**, tap **Share the app**: a QR code appears that a friend can scan with their phone camera, with buttons to send the link on WhatsApp or copy it. Everyone gets their own copy and nobody sees anyone else's data.

## Creating a group

1. On the home page tap **New group**.
2. Enter a name and choose an icon and a colour.
3. Choose the **currency**. It is chosen once and cannot change after the first expense.
4. Tap **Create**.

Each group has three tabs: **Expenses**, **Balances** and **Settle up**. When the trip is over and settled you can **Archive group** from its edit screen; it stays saved in the Archived section.

**Delete a group:** swipe its card on the home page to the left and tap **Delete**, or open it and tap **Edit group** then **Delete group**. It is deleted on all your synced devices, and you can bring it back any time from **Settings → Deleted trips**.

## Members

Inside the group tap **Members**, then **Add member**. A name is required and a phone number is optional. If you enter a number without a country code, **+965** is added automatically.

**Number from your contacts:** on Android tap the contacts button next to the number field and choose the name; the name and number are filled in together. On iPhone tap the number field, then tap **AutoFill Contact** above the keyboard and choose the name.

- **Joining from now or from the start:** if the group already has expenses, Hesba asks when you add someone. **From now** means they share new expenses only and nothing earlier changes. **From the start** adds them to earlier expenses that were recorded for everyone and recalculates their shares. Expenses assigned to specific people do not change. A confirmation screen shows how many expenses are affected before anything happens.
- **Leaving:** nothing is erased. The member keeps all their balances and still appears in balances and settling up, but is no longer selected by default in new expenses. You can **Rejoin** them at any time.
- **Deleting:** only allowed for a member with no expenses or transfers. If they have any, Hesba blocks it and suggests letting them leave instead.

## Adding an expense

Tap the floating **+** button inside the group.

1. Enter the **amount** with the keypad. Arabic and English digits and the Arabic decimal mark are accepted, for example ١٢٫٥٠٠.
2. Choose **who paid**. The payer does not have to be one of the participants: they may have paid for others.
3. Write the **description** and choose a **category** (food, lodging, transport, fuel, groceries, activities, other).
4. Choose the **participants**. All active members are selected by default; tap a name to remove it. Each person's share is previewed instantly.
5. Adjust the **date and time** if needed, then **Save**.

A zero or negative amount, or an expense with no participants, is rejected.

To edit an expense, tap it in the list. **Delete expense** shows an **Undo** bar for a few seconds. If you edit an old expense after recording transfers, balances are recalculated and recorded transfers stay as they are, so only new transfers for the difference are needed.

## How the extra fils are shared

All amounts are whole numbers of the currency's smallest unit (fils for Kuwaiti dinar), with no fractions, so the shares add up to the amount paid **to the last fils**.

When an amount does not divide evenly by the number of participants, one or more fils are left over. Those are handed out **in rotation** based on the expense's number in the group, so the same person does not always bear the extra fils.

**Example:** an expense of 10.000 KWD among 3 members (Ali, Sara and Omar, in join order):
- The base share is 3.333 and one fils is left.
- First expense: Ali gets the extra fils, so shares are 3.334, 3.333 and 3.333.
- Second expense: Sara gets it. Third: Omar. Fourth: back to Ali, and so on.
- The total is always exactly 10.000.

If more than one fils is left, consecutive participants each get one, starting from the one whose turn it is.

## Balances

The **Balances** tab shows for each member what they **paid**, their **share** of the expenses, and the net, with a visual bar.

- A **positive** net means they are owed money.
- A **negative** net means they owe money.
- The nets of all members always add up to zero.

Net = paid − shares + sent to others − received from others. In plain terms: when you send a transfer, what you owe goes down; when you receive one, what you are owed goes down. Balances are never stored; they are recalculated every time from the expenses and transfers, so they stay exact after any edit.

## Settling up and recording a transfer

The **Settle up** tab suggests the fewest transfers (never more than the number of members minus one) so that everyone ends up bearing exactly their own share, like "Ali sends Sara this amount".

- After the money is actually transferred between people (outside the app) tap **Mark as done** to record it, and the balances update.
- **Partial transfer:** tap **Record a transfer**, pick who sends and who receives, and enter an amount lower than what is owed. What was paid is recorded and the rest stays owed.
- If the amount is more than what is owed, Hesba warns you and asks you to confirm the save. It is allowed but flagged.
- Recorded transfers appear under **Completed transfers**, and you can delete one you recorded by mistake.

## WhatsApp

In the **Balances** tab each member has a **WhatsApp** button. It opens WhatsApp with a ready message in the app language: what they paid, their share, what they are owed or owe, and who to send money to. If the member has no phone number, WhatsApp opens so you can pick the contact yourself.

The **Share summary** button prepares a general group message with the total, balances and the transfers to settle up.

## Export: Excel and PDF

Inside the group tap **Report**. It shows a formatted page of expenses, balances and transfers, with two buttons:

- **Export Excel:** a workbook with sheets for expenses, balances, settling up and members, laid out right to left for Arabic.
- **Save PDF:** opens the print dialog; choose to save as PDF.

**On iPhone:** tap **Save PDF**, then share the page and choose **Print** or **Save to Files**. For the Excel file, share it and choose **Save to Files**.

## Sync and backup

Go to **Settings**, then **Sync and backup**.

**Cloud sync:** choose your service: **Google Drive** or **Dropbox**. Tapping a service shows detailed connection steps with the connect button at the bottom. Sign in once on each device with the same account. Hesba keeps each trip in its own file, named after the trip and the day it was created, in a folder of its own inside your account (the Hesba folder in My Drive on Google Drive, Apps/Hesba in Dropbox); it cannot see your other files. Sync runs when the app opens, after each change, and with the **Sync now** button. Its status shows in the icon in the top bar.

- **Record-by-record merge:** for every record the most recently edited version wins, so newer data is never replaced by older data, even if you edited on two devices offline. A deleted item stays deleted on every device until you restore it.
- Offline: everything works and syncing waits.
- When the session ends (with Google, about every hour) the sync icon in the top bar turns red: **tap it** and sign in to resume syncing. Your data on this device stays safe in the meantime.
- If you clear browser data or switch devices, connect the same service with the same account and your data returns.
- **Manual restore:** each trip has a visible file in the app's folder named after the trip and the day it was created, e.g. `Trip - 2026-12-08.json`, and each file is a complete copy of that trip. Download it from Google Drive or Dropbox, then in Hesba tap **Import backup** and pick it. It is merged with your data and nothing is erased.
- **Bring back a deleted trip:** a deleted trip is not lost. Open **Settings → Deleted trips** and tap **Restore** next to it; it returns with its members and expenses on all your devices. Or import the trip's file with **Import backup**: its deleted trips come straight back, with an **Undo** button to cancel.
- Deleted trips are kept in `hesba-deleted.json` so your other devices learn about the deletion; do not delete it from the folder.
- If Dropbox asks you to sign in again after an update, sign in once and syncing continues; some updates need an extra permission.
- To switch services: tap **Disconnect**, then choose the other service. Your data stays on the device and is uploaded to the new one.

**Manual backup:**
- **Export full backup** saves all your data to a JSON file.
- **Import backup** merges the file into your data the same way, **never deletes anything**, and brings back the file's trips if they were deleted.

## Settings

The **Settings** page (the settings icon in the top bar) has, in order:
- **Language:** عربي or English.
- **Theme:** dark, light, or automatic (follows your device).
- **App:** install Hesba on your device, and share it with friends.
- **Sync & backup** (see the previous section).
- **Deleted trips:** bring back any trip you deleted.
- **PIN lock** (see the next section).
- **Contact:** email us or copy the address.
- At the bottom: the **Privacy policy**, then the version (e.g. **V 1.0**) with the day and date it was released below it.

## PIN lock

Go to **Settings**, then **PIN lock**.

- **Set a PIN:** 4 to 6 digits. It is asked when the app opens and after it has been in the background for 2 minutes or more.
- **Change PIN** asks for the current PIN. **Remove PIN** asks for it too. **Lock now** locks immediately.
- After 5 wrong tries a 30-second wait is added, growing with further mistakes.
- The PIN is stored hashed on the device, not as text. It is a **screen lock, not encryption of the data**.

**Forgot your PIN?** Tap "Forgot PIN" on the lock screen:
- If cloud sync is on for this device: sign in to your service again and the PIN is cleared. Your data stays as it is.
- If it is not: the only way to reset is to **delete all data on this device**. A clear warning is shown and you must type a confirmation word. Only do this if you have a backup or your data is in your cloud account.

## Frequently asked questions

### Does it work without internet?
Yes. Recording expenses and all calculations work offline. Only sync waits for a connection.

### Can anyone see my data?
No. It lives on your device and in a private folder in your own cloud account. Hesba has no server, and no tracking or analytics. The **privacy policy** is linked at the bottom of the Settings page.

### One fils looks off. Is that a bug?
No. The extra fils is rotated between participants and the shares always add up to the exact amount. See "How the extra fils are shared".

### I added someone late. How do I fix earlier expenses?
Choose **From the start** so they join earlier expenses recorded for everyone, or **From now** for new ones only.

### A member left. Are their balances lost?
No. They keep everything they are owed or owe and still appear in settling up; they are only left out of new expenses.

### I want to change the group's currency
That is not possible after the first expense. Create a new group with the currency you need.

### I cannot delete a member
Deleting is only allowed for someone with no expenses or transfers. Use **Leave** instead.

### I changed device or lost my data
Connect the same cloud service with the same account in **Settings** and your data returns. Or import the backup you exported.

### How do I get the latest version of Hesba?
Automatically. When you open the app it checks for a new version and downloads it in the background, then **A new version of Hesba is ready** shows at the top. Tap **Update now** to reload in a second, or **Later** and the new version starts the next time you open the app. Updating never touches your data, and the message waits while you are entering an expense so nothing you type is lost.

### Where do I see the version?
At the bottom of **Settings**: the version (e.g. **V 1.0**) and, below it, the day and date it was released, e.g. “Released on Tuesday 2026/12/08”.

### I want to remove Hesba from my iPhone and add it again
Removing the app from the iPhone Home Screen **deletes its data on the device** too. So before removing it, open **Settings** and tap **Sync now** until it shows “Synced”, or export a **full backup**. After adding it again from Safari, connect the same cloud service with the same account and your trips come back, or import the backup. This is also how to get a new Hesba icon on iPhone if the design changes, since iPhone keeps the icon from the moment it was added.

### How do I contact you?
For questions and feedback, email hsnalsarraf@hotmail.com, or in **Settings → Contact** tap **Email us**.
