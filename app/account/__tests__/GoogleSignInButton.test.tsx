import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GoogleSignInButton } from '../GoogleSignInButton';

jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: jest.fn().mockImplementation(() => ({ providerId: 'google.com', setCustomParameters: jest.fn() })),
  signInWithPopup: jest.fn(),
  updateProfile: jest.fn(),
  getIdTokenResult: jest.fn(async () => ({ claims: {} })),
  getAuth: jest.fn(() => ({})),
}));

const auth = () => require('firebase/auth');
const firebaseError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}) for someone@example.com`), { code });
const button = () => screen.getByRole('button', { name: /google/i });

beforeEach(() => {
  jest.clearAllMocks();
  window.alert = jest.fn();
  sessionStorage.clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe('GoogleSignInButton', () => {
  test('signs in, reads the admin claim from a fresh token and finishes like email login', async () => {
    const user = { uid: 'google-uid', displayName: 'Existing Name' };
    auth().signInWithPopup.mockResolvedValue({ user });
    sessionStorage.setItem('role', 'admin');
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('User logged in!'));
    expect(auth().getIdTokenResult).toHaveBeenCalledWith(user, true);
    expect(sessionStorage.getItem('anonymous')).toBe('false');
    expect(sessionStorage.getItem('role')).toBeNull();
  });

  test('does not update the user profile itself (Firebase may still change Auth data)', async () => {
    auth().signInWithPopup.mockResolvedValue({ user: { uid: 'google-uid', displayName: 'Chosen Name' } });
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    await waitFor(() => expect(window.alert).toHaveBeenCalled());
    expect(auth().updateProfile).not.toHaveBeenCalled();
  });

  test('shows the admin message only for the verified claim', async () => {
    auth().signInWithPopup.mockResolvedValue({ user: { uid: 'any-uid' } });
    auth().getIdTokenResult.mockResolvedValueOnce({ claims: { admin: true } });
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Admin logged in!'));
  });

  test('a closed popup is a quiet cancel: no error, button usable again', async () => {
    auth().signInWithPopup.mockRejectedValue(firebaseError('auth/popup-closed-by-user'));
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    await waitFor(() => expect(button()).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(window.alert).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('anonymous')).toBeNull();
  });

  test('a blocked popup shows a fixed message and logs only the code', async () => {
    auth().signInWithPopup.mockRejectedValue(firebaseError('auth/popup-blocked'));
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent(/allow pop-ups/i);
    expect(button()).toBeEnabled();
    expect(window.alert).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[google-sign-in] failed', { code: 'auth/popup-blocked' });
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toContain('someone@example.com');
    expect(screen.getByRole('alert')).not.toHaveTextContent('someone@example.com');
  });

  test('clears an earlier error when the user tries again', async () => {
    auth().signInWithPopup.mockRejectedValueOnce(firebaseError('auth/network-request-failed'));
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent(/network error/i);
    auth().signInWithPopup.mockRejectedValueOnce(firebaseError('auth/popup-closed-by-user'));
    fireEvent.click(button());
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  test('recovers when Google succeeds but finishing the sign-in throws', async () => {
    const user = { uid: 'google-uid' };
    auth().signInWithPopup.mockResolvedValue({ user });
    // e.g. storage blocked by the browser; the error text must never reach the UI or logs
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('blocked for someone@example.com', 'SecurityError');
    });
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't be completed/i);
    expect(button()).toBeEnabled();
    expect(window.alert).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[google-sign-in] completion failed', { code: 'unknown' });
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toContain('someone@example.com');
    expect(screen.getByRole('alert')).not.toHaveTextContent('someone@example.com');

    // A second attempt works
    fireEvent.click(button());
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('User logged in!'));
    expect(auth().signInWithPopup).toHaveBeenCalledTimes(2);
    expect(setItem).toHaveBeenLastCalledWith('anonymous', 'false');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('opens only one popup when clicked twice', async () => {
    let resolve!: (value: unknown) => void;
    auth().signInWithPopup.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<GoogleSignInButton />);
    fireEvent.click(button());
    fireEvent.click(button());
    expect(button()).toBeDisabled();
    expect(auth().signInWithPopup).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ user: { uid: 'google-uid' } }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(1));
  });
});
