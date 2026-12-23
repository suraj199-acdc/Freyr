
const authDB = window.supabase.createClient(
  window.FREYR_SUPABASE_URL,
  window.FREYR_SUPABASE_KEY
);

const authForm = document.querySelector('#auth-form');
const authSwitch = document.querySelector('#auth-switch');
const authMessage = document.querySelector('#auth-message');
const authHeading = document.querySelector('#auth-heading');
const authDescription = document.querySelector('#auth-description');
const authSubmit = document.querySelector('#auth-submit');
const nameField = document.querySelector('#name-field');
const nameInput = document.querySelector('#auth-name');
const emailInput = document.querySelector('#auth-email');
const passwordInput = document.querySelector('#auth-password');

let signupMode = new URLSearchParams(location.search).get('mode') === 'signup';

function renderAuthMode() {
  authHeading.textContent = signupMode ? 'Create your account.' : 'Welcome back.';
  authDescription.textContent = signupMode
    ? 'Join the FREYR digital workspace.'
    : 'Sign in to continue to your account.';
  authSubmit.textContent = signupMode ? 'Create account ↗' : 'Log in ↗';
  authSwitch.textContent = signupMode
    ? 'Already have an account? Log in'
    : 'New to FREYR? Create an account';
  nameField.hidden = !signupMode;
  nameInput.required = signupMode;
  passwordInput.autocomplete = signupMode ? 'new-password' : 'current-password';
}

authSwitch.addEventListener('click', () => {
  signupMode = !signupMode;
  authMessage.textContent = '';
  renderAuthMode();
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  authMessage.textContent = 'Please wait...';

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  let result;

  if (signupMode) {
    result = await authDB.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: nameInput.value.trim() },
        emailRedirectTo: location.origin + location.pathname.replace('auth.html', 'index.html')
      }
    });
  } else {
    result = await authDB.auth.signInWithPassword({ email, password });
  }

  authSubmit.disabled = false;

  if (result.error) {
    authMessage.textContent = result.error.message;
    return;
  }

  if (signupMode && !result.data.session) {
    authMessage.textContent = 'Account created. Check your email to confirm your address, then log in.';
    return;
  }

  authMessage.textContent = 'Signed in. Checking account...';

  const user = result.data.user;
  const {data:profile, error:profileError} = await authDB
    .from('profiles').select('role').eq('id', user.id).maybeSingle();

  if (profileError) {
    authMessage.textContent = 'Signed in, but could not check your profile: ' + profileError.message;
    return;
  }

  if (profile?.role === 'admin') {
    location.href = 'admin/';
  } else {
    location.href = 'index.html';
  }
});

renderAuthMode();

(async () => {
  const {data:{session}} = await authDB.auth.getSession();
  if (session) {
    const {data:profile} = await authDB.from('profiles')
      .select('role').eq('id', session.user.id).maybeSingle();
    if (profile?.role === 'admin') location.href = 'admin/';
    else location.href = 'index.html';
  }
})();
