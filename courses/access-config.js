// Course access settings, shared by every course page.
window.ACCESS_CONFIG = {
  // Shown on the lock screen. Keep these matching MEETINGS_REQUIRED and ACCESS_DAYS in Code.gs.
  meetingsRequired: 3,
  accessDays: 30,

  // The Apps Script web app URL (ends in /exec). Paste it here after deploying.
  scriptUrl: "https://script.google.com/a/macros/umn.edu/s/AKfycbwL0bZK70ByHK3K4nPklTDyEXJ-yivR9C6YF7CUh421apFf1gElfc_YOD9d6Yoa1Ndc/exec",

  // Public half of the signing key. Safe to share. The private half lives
  // only in the Apps Script's Script Properties.
  publicKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1jVTQfqSpPyBfuVsrxYsbL/ZelDF3Jds2xaUOJ9R+FpRibIbtZPsWHTzpADYr7lAZvyuVvuoLaoSATh4C8w0ROHaXGOxTYq1JRltEhswZE5RVVFhU973jcg9aNj43FRYvxBK79GIrhJogHgaXpt82aYlWjjcVUTEyOuB5DJ7AEpq5FUeHGucUkdF9mOjRpo0cT+yA6QFdV9MWAZXP6tuG+C//LOxlpOuePL5i7gkE9r3rDwbAHV9FezxwA4dZbsG48eFasn/NEM813HGV6sKqYKho6xUvWHxS7dtgy/FlDIVZijIeXcXRwDCtcj/vcyuPy1dF47YGr+RiwVZ22mcMwIDAQAB",
};
