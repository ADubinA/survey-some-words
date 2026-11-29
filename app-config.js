// Paste your Firebase web app config here and edit the survey prompt.
// This browser config is public; database access is controlled by Firebase rules.
export const appConfig = {
  title: "Word Commons",
  description: "Share what a word means to you and see what others say.",
  surveyKey: "trust",
  word: "Trust",
  prompt: "What does trust mean to you?",
  firebase: {
    apiKey: "PASTE_FROM_FIREBASE",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    databaseURL: "https://YOUR_DATABASE.REGION.firebasedatabase.app",
    projectId: "YOUR_PROJECT_ID",
    appId: "PASTE_FROM_FIREBASE"
  }
};
