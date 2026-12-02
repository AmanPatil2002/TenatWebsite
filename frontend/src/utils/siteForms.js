import axios from "axios";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export const installSiteFormHandler = ({
  siteId,
  iframeRef,
  onSubmitted,
}) => {
  if (!siteId) return () => {};

  const pending = new WeakSet();
  const onMessage = async (event) => {
    if (
      event.data?.type !== "tenant-site-form-submit" ||
      (iframeRef?.current && event.source !== iframeRef.current.contentWindow)
    ) return;

    const form = event.data.form;
    if (!form || typeof form.resource !== "string") return;
    if (pending.has(form)) return;
    pending.add(form);

    const payload = { ...form.fields, website: form.website || "" };
    try {
      await axios.post(
        `${API_URL}/sites/${siteId}/public/${encodeURIComponent(form.resource)}`,
        payload,
      );
      onSubmitted?.(form.resource);
      event.source?.postMessage({
        type: "tenant-site-form-result",
        success: true,
        message: "Submission received successfully",
      }, "*");
    } catch (error) {
      event.source?.postMessage({
        type: "tenant-site-form-result",
        success: false,
        message:
          error.response?.data?.message ||
          "Could not submit the form. Please try again.",
      }, "*");
    } finally {
      pending.delete(form);
    }
  };

  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
};

export const SITE_FORM_SCRIPT = `
<script>
(() => {
  const attach = () => {
    document.querySelectorAll('form[data-form]').forEach((form) => {
      if (form.__tenantFormBound) return;
      form.__tenantFormBound = true;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (form.__tenantSubmitting) return;
        form.__tenantSubmitting = true;
        const button = form.querySelector('[type="submit"], button');
        if (button) {
          if (!button.hasAttribute('data-original-text')) {
            button.setAttribute('data-original-text', button.textContent || 'Submit');
          }
          button.disabled = true;
        }

        const fields = {};
        const formData = new FormData(form);
        formData.forEach((value, key) => {
          if (!/^website$/i.test(key)) fields[key] = value;
        });
        let status = form.querySelector('[data-form-status]');
        if (!status) {
          status = document.createElement('p');
          status.setAttribute('data-form-status', '');
          status.setAttribute('role', 'status');
          form.appendChild(status);
        }
        status.textContent = 'Submitting...';
        status.removeAttribute('data-state');

        const honeypot = form.elements.namedItem('website');
        parent.postMessage({
          type: 'tenant-site-form-submit',
          form: {
            resource: form.getAttribute('data-form'),
            fields,
            website: honeypot ? honeypot.value : ''
          }
        }, '*');

        let isCompleted = false;
        const cleanup = () => {
          if (isCompleted) return;
          isCompleted = true;
          window.removeEventListener('message', onResult);
          if (timer) clearTimeout(timer);
          form.__tenantSubmitting = false;
          if (button) {
            button.disabled = false;
            const orig = button.getAttribute('data-original-text');
            if (orig) button.textContent = orig;
          }
        };

        const onResult = (message) => {
          try {
            if (!message || typeof message.data !== 'object' || message.data === null) return;
            if (message.data.type !== 'tenant-site-form-result') return;
            cleanup();
            const success = message.data.success === true;
            status.setAttribute('data-state', success ? 'success' : 'error');
            status.textContent = String(
              message.data.message ||
                (success ? 'Submission received successfully.' : 'Could not submit the form. Please try again.')
            );
            if (success) form.reset();
          } catch (e) {
            cleanup();
            status.setAttribute('data-state', 'error');
            status.textContent = 'Could not submit the form. Please try again.';
          }
        };

        window.addEventListener('message', onResult);

        const timer = setTimeout(() => {
          cleanup();
          status.setAttribute('data-state', 'error');
          status.textContent = 'Submission timed out. Please try again.';
        }, 15000);
      });
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attach, { once: true });
  } else {
    attach();
  }
  // Re-attach if CKEditor injects forms after load
  const observer = new MutationObserver(attach);
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
})();
</script>`;
