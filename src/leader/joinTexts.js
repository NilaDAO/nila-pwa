// Plan 054 (Join: one SMS for every member): every new text of Add a member and Join the union, in one place.
// TEXTS: for approval (Carst)
export const JOIN_TEXTS = {
  // Add a member and G2 Join the union: the button that sends the one SMS (link and code).
  send: 'Send SMS',
  // The progress screen (26 Nov, simplified): next to the time the SMS went; and once the member has joined.
  again: 'Send again',
  joined: 'Joined ✓',
  // Add a member, #sent: the first progress step.
  sent: 'SMS sent',
  // The join card after the SMS.
  title: 'Join the union',
  how: 'Smartphone: scan the QR. Other phone: enter the code.',
  scan: "Scan the member's QR",
  // 26 Nov: the code is behind a tappable line under the QR button; with it open, the info bar says what it means.
  scanQr: 'Scan QR code',
  noInternet: 'No phone with internet',
  cancel: 'Cancel',
  movedNote: "Log in on a phone with the member's number, then scan its QR.",
  // Add a member, Scan QR code: a QR that is not a new member's.
  qrKnown: 'This member has joined already: find them in Members.',
  qrOther: 'Not a member QR.',
  codeNote: 'With the code the member has no app. To use the app later: Recover on this phone (4 hours wait).',
  code: 'Code from the SMS',
  check: 'Check the code',
  // Plan 057, back to self mode: a new phone's Join QR may be a member's new phone (assist or SMS member).
  newOrMember: "New member, or a member's new phone?",
  newMember: 'New member',
  memberNewPhone: "A member's new phone",
  whichMember: 'Which member?',
  noOtherMembers: 'No member without the app in your union.',
  // G2, a member whose title sits on a placeholder: the number the SMS goes to.
  number: "Member's phone number",
};
