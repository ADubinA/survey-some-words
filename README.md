# Word Commons

Word Commons is a self-paced, mobile-friendly survey with a live word cloud. Each browser session can submit several concepts in one response, one per line. Refreshing preserves access to edit or delete it during that session.

## Set up Firebase Spark

1. In the [Firebase console](https://console.firebase.google.com/), create or select a Spark project. Register a Web app and create a Realtime Database.
2. In **Authentication → Sign-in method**, enable **Anonymous**.
3. Copy the public Web app configuration into `app-config.js`, including the database URL from **Realtime Database**. Keep service-account keys out of the repository.
4. Publish `firebase-database.rules.json` from the database's **Rules** tab. With the Firebase CLI already authenticated, the equivalent command is `firebase deploy --only database --project YOUR_PROJECT_ID`.

The rules allow public reads at `answers/{surveyKey}`. Writes at `answers/{surveyKey}/{uid}` require the matching authenticated UID. Each record contains `text` and `createdAt`. The starter's existing data can stay in place by setting `surveyKey` to its existing database key.

## Configure the prompt

Set `prompt` in `app-config.js` to change the question and `word` to set which terms the cloud should skip. The current prompt is “What are your kinks and desires?” and uses the `kinks-and-desires` key. Keep the same key to retain responses for that prompt. Choose a new key when starting a new survey.

The cloud keeps each line together, even when it contains spaces or commas. Blank lines, common English words on their own, and the configured prompt terms are excluded. Each concept counts once per response. The page shows the cloud and the visitor’s own full response. The raw responses remain publicly readable in Firebase.

## Publish on GitHub Pages

1. Push the project files to `main` in a public GitHub repository.
2. Open **Settings → Pages**, select **Deploy from a branch**, and choose `main` and `/ (root)`. Share the URL GitHub Pages provides.
3. In Firebase Authentication settings, add the Pages hostname, such as `your-name.github.io`, to **Authorized domains**.

The survey is static and needs no build step. For local preview, serve this directory with a static web server and open the HTTP URL in a browser.

Firebase Spark allows up to 100 simultaneous Realtime Database connections. Visitors can submit at different times, so the survey can collect more than 100 responses over time. [Firebase Realtime Database limits](https://firebase.google.com/docs/database/usage/limits)

## Verify the published survey

1. Open the Pages URL on a phone and in a separate browser profile. Submit several concepts on separate lines, including one with spaces. Wait for **Saved** and verify that each concept appears as one entry in both clouds without refreshing.
2. Refresh the submitting tab. Confirm it still shows **Edit** and **Delete my response**. Start an edit and submit from the other profile. Confirm the draft stays intact. Save the edit and confirm both screens update.
3. In Firebase's **Rules Playground**, simulate a delete at `/answers/{surveyKey}/{firstUid}` with authentication enabled and the second visitor's UID. Use the two anonymous users created during the check and confirm that Firebase denies the delete. This simulation leaves the response in place.
4. Choose **Delete my response** in the submitting tab. Wait for **Deleted**, confirm the response disappears from both screens, and check that the submitting tab offers **Submit** again.
