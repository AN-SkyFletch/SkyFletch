// Links in emails come back with a token after the #. This loads before app.js, which rewrites the address, and keeps the token for account.js.
(function () {
if (!/access_token=|error_description=/.test(location.hash)) return;
window.EMAIL_LINK = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, '', location.pathname + '#account');
})();
