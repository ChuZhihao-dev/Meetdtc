import { Component } from '@theme/component';

/** Native contact form enhancement; validation/submission still work without JS. */
class FooterDiagnosis extends Component {
  #controller;
  #form;
  #website;
  #submitting = false;
  #submitTimeout;

  connectedCallback() {
    super.connectedCallback();
    this.#initialize();
  }

  updatedCallback() {
    super.updatedCallback();
    this.#cleanup();
    this.#initialize();
  }

  disconnectedCallback() {
    this.#cleanup();
    super.disconnectedCallback();
  }

  #initialize() {
    this.#form = this.querySelector('form');
    if (!this.#form) return;
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.#website = this.#form.querySelector('[data-footer-diagnosis-website]');
    this.#form.addEventListener('submit', this.#submit, { signal, capture: this.hasAttribute('data-inline-submit') });
    this.#form.addEventListener('footer:verified-submit', (event) => {
      if (!this.#submitting) return;
      event.preventDefault();
      void this.#sendContact();
    }, { signal });
    this.#website?.addEventListener('blur', this.#normalize, { signal });
    window.addEventListener('pageshow', (event) => { if (event.persisted) this.#reset(); }, { signal });
    this.#reset();
    this.#setPackageContext();
    this.#restoreFeedback();
  }

  #setPackageContext() {
    const input = this.#form.querySelector('[data-website-package]');
    if (!(input instanceof HTMLInputElement)) return;
    const packageName = new URL(location.href).searchParams.get('website_package')?.trim().slice(0, 160) ?? '';
    input.value = packageName;
    input.disabled = !packageName;
    const summary = this.#form.querySelector('[data-website-package-summary]');
    const name = this.#form.querySelector('[data-website-package-name]');
    if (summary instanceof HTMLElement && name instanceof HTMLElement) {
      name.textContent = packageName;
      summary.hidden = !packageName;
    }
  }

  #normalize = () => {
    if (!(this.#website instanceof HTMLInputElement)) return;
    const value = this.#website.value.trim();
    if (value && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
      this.#website.value = `https://${value.replace(/^\/+/, '')}`;
    }
  };

  #submit = (event) => {
    if (this.#submitting) {
      event.preventDefault();
      if (this.hasAttribute('data-inline-submit')) event.stopImmediatePropagation();
      return;
    }
    this.#normalize();
    if (!this.#form.checkValidity()) {
      event.preventDefault();
      return;
    }
    if (this.hasAttribute('data-inline-submit')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.#submitting = true;
      const button = this.#form.querySelector('[type="submit"]');
      button?.setAttribute('aria-busy', 'true');
      button?.setAttribute('aria-disabled', 'true');
      const feedback = this.querySelector('[data-footer-submit-feedback]');
      if (feedback) {
        feedback.hidePopover?.();
        feedback.hidden = true;
      }
      this.#submitTimeout = window.setTimeout(() => this.#showResult(false), 120000);
      const form = this.#form;
      const signal = this.#controller.signal;
      if (window.Shopify?.captcha?.protect) {
        window.Shopify.captcha.protect(form, () => {
          if (!signal.aborted && this.#submitting) form.submit();
        });
      } else {
        form.submit();
      }
      return;
    }
    const signal = this.#controller.signal;
    // Other handlers may cancel native submission. No timers outlive the component.
    queueMicrotask(() => {
      if (signal.aborted || event.defaultPrevented) return;
      this.#submitting = true;
      // Store only the form identity, never enquiry content. Storage may be unavailable.
      try {
        sessionStorage.setItem('contact-submission', JSON.stringify({ id: this.#form.id, path: location.pathname, time: Date.now() }));
      } catch {}
      const button = this.#form.querySelector('[type="submit"]');
      button?.setAttribute('aria-disabled', 'true');
      button?.setAttribute('aria-busy', 'true');
      const status = button?.querySelector('[data-contact-submit-status]');
      if (status instanceof HTMLElement) status.textContent = status.dataset.loadingLabel ?? '';
    });
  };

  async #sendContact() {
    window.clearTimeout(this.#submitTimeout);
    const signal = this.#controller.signal;
    this.#submitTimeout = window.setTimeout(() => this.#controller.abort(), 30000);
    try {
      const action = new URL(this.#form.action);
      action.hash = '';
      const response = await fetch(action, {
        method: 'POST',
        body: new URLSearchParams(new FormData(this.#form)),
        credentials: 'same-origin',
        signal,
      });
      const html = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (signal.aborted) return;
      const result = html.getElementById(this.#form.id)?.querySelector('[data-contact-feedback]');
      const challenge = /\/challenge\/?$/.test(new URL(response.url || action).pathname)
        || html.querySelector('.shopify-challenge__container');
      const success = response.ok && !challenge && (
        result?.dataset.feedbackKind === 'success'
        || (!result && response.redirected && new URL(response.url).searchParams.get('contact_posted') === 'true')
      );
      this.#showResult(success, challenge ? undefined : result?.textContent?.trim());
    } catch {
      if (this.isConnected) this.#showResult(false);
    } finally {
      window.clearTimeout(this.#submitTimeout);
      if (signal.aborted && this.isConnected) {
        this.#cleanup();
        this.#initialize();
      }
    }
  }

  #showResult(success, message) {
    this.#reset();
    const feedback = this.querySelector('[data-footer-submit-feedback]');
    if (!feedback) return;
    feedback.textContent = message || (success ? feedback.dataset.success : feedback.dataset.error);
    feedback.hidden = false;
    feedback.showPopover?.();
  }

  #restoreFeedback() {
    const feedback = this.#form.querySelector('[data-contact-feedback]');
    if (!(feedback instanceof HTMLElement)) return;
    let pending;
    try { pending = JSON.parse(sessionStorage.getItem('contact-submission') ?? 'null'); } catch {}
    const anchor = location.hash.slice(1);
    const hasFormAnchor = /^(FooterDiagnosis-|DiagnosisDrawerForm-|ContactEnquiry-)/.test(anchor);
    const hasPending = pending?.path === location.pathname && Number.isFinite(pending?.time) && Date.now() - pending.time < 600000;
    const matches = hasFormAnchor ? anchor === this.#form.id : hasPending ? pending.id === this.#form.id : !feedback.hidden;
    feedback.hidden = !matches;
    if (!matches) return;
    try { sessionStorage.removeItem('contact-submission'); } catch {}
    const signal = this.#controller.signal;
    queueMicrotask(() => {
      if (signal.aborted) return;
      this.dispatchEvent(new CustomEvent('contact:feedback', { bubbles: true }));
      // The drawer focuses feedback after opening; other forms focus it directly.
      if (!this.closest('dialog')) feedback.focus();
    });
  }

  #reset = () => {
    window.clearTimeout(this.#submitTimeout);
    this.#submitting = false;
    const button = this.#form?.querySelector('[type="submit"]');
    button?.removeAttribute('aria-disabled');
    button?.removeAttribute('aria-busy');
    const status = button?.querySelector('[data-contact-submit-status]');
    if (status) status.textContent = '';
  };

  #cleanup() {
    this.#controller?.abort();
    this.#reset();
  }
}

if (!customElements.get('footer-diagnosis')) {
  customElements.define('footer-diagnosis', FooterDiagnosis);
}

// Share submission feedback without changing either form's fields or markup contract.
if (!customElements.get('contact-enquiry-form')) {
  customElements.define('contact-enquiry-form', class extends FooterDiagnosis {});
}
