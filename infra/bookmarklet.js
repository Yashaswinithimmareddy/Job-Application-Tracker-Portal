// Chrome Bookmarklet: Save current job posting directly to Job Tracker Portal
// Drag/paste as a bookmark URL starting with `javascript:`
(() => {
  const title =
    document.querySelector('h1')?.innerText?.trim() ||
    document.title.split('|')[0].trim();
  const selection = window.getSelection()?.toString()?.trim();
  const jdText = selection || document.body.innerText.slice(0, 3000);
  const portalUrl = 'http://localhost:3000/import';
  const params = new URLSearchParams({
    url: window.location.href,
    roleTitle: title,
    jdText,
  });
  window.open(`${portalUrl}?${params.toString()}`, '_blank');
})();
