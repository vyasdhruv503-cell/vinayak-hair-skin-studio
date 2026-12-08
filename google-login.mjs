const FALLBACK_CLIENT_ID = '135458455222-fkf08bo9c6p2ba1m0532ghrboe2d3gct.apps.googleusercontent.com';

function parseGoogleJwt(token) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

async function resolveClientId() {
  try {
    const response = await fetch('/api/customer/google-config');
    if (response.ok) {
      const data = await response.json();
      if (data && 'clientId' in data) return data.clientId;
    }
    if (response.status !== 404) return null;
  } catch {
    // API not reachable (e.g. static hosting fallback)
  }
  return FALLBACK_CLIENT_ID;
}

async function isSignedInCustomer() {
  try {
    const response = await fetch('/api/customer/profile');
    if (response.ok) return true;
    if (response.status === 401) {
      localStorage.removeItem('vinayak_customer');
      return false;
    }
  } catch {
    // API not reachable
  }
  return Boolean(localStorage.getItem('vinayak_customer'));
}

const profileArea = document.querySelector('#google-signin');
const profileMessage = document.querySelector('#google-login-message');
const bookingArea = document.querySelector('#booking-google-signin');

function setStatusMessage(text) {
  if (profileMessage) profileMessage.textContent = text;
}

window.handleGoogleCredentialResponse = async function (result) {
  setStatusMessage('Signing in with Google…');
  try {
    if (!result?.credential) throw Error('Google sign-in did not return a credential.');

    let signedInSuccessfully = false;
    let useStaticFallback = false;

    try {
      const signedIn = await fetch('/api/customer/google-login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({credential: result.credential})
      });
      if (signedIn.ok) {
        localStorage.removeItem('vinayak_customer');
        const profileCheck = await fetch('/api/customer/profile');
        if (profileCheck.status === 401) {
          throw Error('Google sign-in succeeded, but your browser blocked the session cookie. Please enable cookies for this site and try again.');
        }
        signedInSuccessfully = true;
      } else if (signedIn.status === 404) {
        useStaticFallback = true;
      } else {
        const data = await signedIn.json().catch(() => ({}));
        throw Error(data.error || 'Google sign-in failed.');
      }
    } catch (err) {
      if (err?.name === 'TypeError') {
        useStaticFallback = true;
      } else {
        throw err;
      }
    }

    if (!signedInSuccessfully && useStaticFallback) {
      const payload = parseGoogleJwt(result.credential);
      if (payload && payload.sub) {
        const customer = {
          id: payload.sub,
          username: 'g' + payload.sub.slice(0, 10),
          name: payload.name || 'Google customer',
          email: payload.email || '',
          phone: '',
          provider: 'google',
          created: new Date().toISOString()
        };
        localStorage.setItem('vinayak_customer', JSON.stringify(customer));
        try {
          const all = JSON.parse(localStorage.getItem('vinayak_all_customers') || '[]');
          const idx = all.findIndex(c => c.id === customer.id || (customer.email && c.email === customer.email));
          if (idx >= 0) all[idx] = {...all[idx], ...customer};
          else all.unshift(customer);
          localStorage.setItem('vinayak_all_customers', JSON.stringify(all));
        } catch {}
        signedInSuccessfully = true;
      }
    }

    if (signedInSuccessfully) {
      location.reload();
    } else {
      throw Error('Google sign-in could not be completed.');
    }
  } catch (error) {
    setStatusMessage(error.message || 'Google sign-in failed.');
  }
};

if (profileArea || bookingArea) {
  try {
    const clientId = await resolveClientId();
    if (clientId) {
      const showBookingGoogle = bookingArea ? !(await isSignedInCustomer()) : false;

      const initGsi = () => {
        if (!window.google?.accounts?.id) {
          setStatusMessage('Google sign-in could not load. Please use your username instead.');
          return;
        }
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: window.handleGoogleCredentialResponse
        });

        if (profileArea) {
          profileArea.hidden = false;
          const buttonEl = document.querySelector('#google-button');
          if (buttonEl) {
            buttonEl.replaceChildren();
            window.google.accounts.id.renderButton(buttonEl, {
              type: 'standard',
              theme: 'outline',
              size: 'large',
              text: 'continue_with',
              shape: 'rectangular',
              width: Math.min(320, buttonEl.clientWidth || 320)
            });
          }
        }

        if (bookingArea && showBookingGoogle) {
          bookingArea.hidden = false;
          const bookingBtn = document.querySelector('#booking-google-button');
          if (bookingBtn) {
            bookingBtn.replaceChildren();
            window.google.accounts.id.renderButton(bookingBtn, {
              type: 'standard',
              theme: 'outline',
              size: 'large',
              text: 'signin_with',
              shape: 'rectangular',
              width: Math.min(280, bookingBtn.clientWidth || 280)
            });
          }
        }
      };

      const ensureScript = () => {
        if (window.google?.accounts?.id) {
          initGsi();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = initGsi;
        script.onerror = () => {
          if (profileArea) profileArea.hidden = false;
          setStatusMessage('Google sign-in could not load. Please use your username instead.');
        };
        document.head.append(script);
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ensureScript);
      } else {
        ensureScript();
      }
    }
  } catch (error) {
    setStatusMessage(error.message);
  }
}
