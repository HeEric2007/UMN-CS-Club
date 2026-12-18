/*
 * ============================================================
 *  SITE CONFIG — this is the only file you need to edit.
 *  Leave a URL as "" and the site shows a "coming soon" state.
 * ============================================================
 */
window.SITE_CONFIG = {
  // Google Form link for attendance. In Google Forms: Send → link icon (🔗)
  // → "Shorten URL" → Copy. Paste it here; the QR code updates automatically.
  attendanceFormUrl: "https://forms.gle/zMo6cYztuTAKCfD87",

  // The two course sites. Both point at the sign-in test page for now.
  courses: {
    dsa: "courses/test/",           // LeetCode / DSA course site
    systemDesign: "courses/test/",  // System Design course site
  },

  // Courses are members-only. This number is shown on the site as the
  // check-ins needed to unlock them (the course sites do the actual checking).
  courseAccess: {
    meetingsRequired: 3,
  },

  // Board members. Add/remove entries freely; order = display order.
  // photo is optional (a path like "images/alex.jpg" or a URL).
  board: [
    { name: "Ravindu Ranasinghe", linkedin: "https://www.linkedin.com/in/ravindu25/", photo: "" },
    { name: "Eric He",            linkedin: "https://www.linkedin.com/in/erichaoranhe/", photo: "" },
    { name: "Omar El-Banna",      linkedin: "https://www.linkedin.com/in/omarel-banna/", photo: "" },
    { name: "Verayn Naikwad",     linkedin: "", photo: "" },
    { name: "Abdirahman Ahmed",   linkedin: "", photo: "" },
    { name: "Rohan Mangiligay",   linkedin: "", photo: "" },
  ],

  // Discord invite + socials. Shown on the Home page and in every page's footer.
  // An empty link shows as "Soon" on Home and is hidden in the footer.
  discord: "https://discord.gg/uWrYd3KcZq",
  socials: {
    instagram: { url: "https://www.instagram.com/umn_leetcode/" },  // old handle; swap in the new one after the name change
  },
  email: "",  // optional, e.g. "yourclub@umn.edu"

  // Background: the colors the pixel stars are picked from.
  background: {
    colors: ["#FFFFFF", "#FFFFAA", "#AAAAFF", "#FFAAAA", "#AAFFAA", "#FFAAFF", "#AAFFFF"],
  },
};
