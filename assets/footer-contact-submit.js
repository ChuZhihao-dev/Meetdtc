// Run while the footer is parsed, before Shopify captures submit for CAPTCHA.
(() => {
  const form = document.currentScript?.closest('footer-diagnosis')?.querySelector('form');
  if (!form || form.submit !== HTMLFormElement.prototype.submit) return;
  form.submit = function () {
    const event = new Event('footer:verified-submit', { cancelable: true });
    if (form.dispatchEvent(event)) HTMLFormElement.prototype.submit.call(form);
  };
})();
