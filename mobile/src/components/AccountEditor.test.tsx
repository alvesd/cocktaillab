import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccountEditor } from './AccountEditor';
import { HttpStatusError } from '../api/client';
import { useMobileBar } from '../context/MobileBarContext';

jest.mock('../context/MobileBarContext', () => ({ useMobileBar: jest.fn() }));

const updateProfile = jest.fn();
const changePassword = jest.fn();

function type(label: string, value: string) {
  fireEvent.changeText(screen.getByLabelText(label), value);
}

describe('AccountEditor', () => {
  beforeEach(() => {
    updateProfile.mockReset().mockResolvedValue(undefined);
    changePassword.mockReset().mockResolvedValue(undefined);
    (useMobileBar as jest.Mock).mockReturnValue({
      user: { id: 1, name: 'Darrin', email: 'darrin@example.com' },
      updateProfile,
      changePassword,
    });
    render(<AccountEditor />);
  });

  describe('profile', () => {
    const openAndSave = (name: string, email: string) => {
      type('Display Name', name);
      type('Login Email (Username)', email);
      fireEvent.press(screen.getByLabelText('Save Changes'));
    };

    beforeEach(() => fireEvent.press(screen.getByLabelText('Edit name and email')));

    it('prefills the current account and saves trimmed changes', async () => {
      expect(screen.getByLabelText('Display Name').props.value).toBe('Darrin');
      expect(screen.getByLabelText('Login Email (Username)').props.value).toBe(
        'darrin@example.com'
      );

      openAndSave('  New Name ', ' new@example.com ');

      expect(await screen.findByText(/^Account details updated\./)).toBeTruthy();
      expect(updateProfile).toHaveBeenCalledWith({
        name: 'New Name',
        email: 'new@example.com',
      });
      expect(screen.queryByLabelText('Display Name')).toBeNull();
    });

    it.each([
      ['   ', 'new@example.com', 'Display name is required.'],
      ['Darrin', '', 'Enter a valid login email address.'],
      ['Darrin', 'not-an-email', 'Enter a valid login email address.'],
      ['Darrin', 'two words@example.com', 'Enter a valid login email address.'],
    ])('rejects name %p with email %p', (name, email, message) => {
      openAndSave(name, email);
      expect(screen.getByText(message)).toBeTruthy();
      expect(updateProfile).not.toHaveBeenCalled();
    });

    it.each([
      [
        new HttpStatusError(
          'HTTP 422: The email has already been taken.',
          422,
          'The email has already been taken.'
        ),
        'The email has already been taken.',
      ],
      [
        new HttpStatusError('HTTP 401: Unauthenticated.', 401, 'Unauthenticated.'),
        'Your session has expired. Sign out, then sign in again.',
      ],
      [
        new TypeError('Network request failed'),
        'Could not reach your Bar Assistant server. Check your connection and try again.',
      ],
    ])('shows %p clearly and keeps the typed values', async (error, message) => {
      updateProfile.mockRejectedValue(error);
      openAndSave('Darrin', 'taken@example.com');
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.getByLabelText('Login Email (Username)').props.value).toBe(
        'taken@example.com'
      );
    });

    it('discards edits on cancel', () => {
      type('Display Name', 'Someone Else');
      fireEvent.press(screen.getByText('Cancel'));
      fireEvent.press(screen.getByLabelText('Edit name and email'));
      expect(screen.getByLabelText('Display Name').props.value).toBe('Darrin');
      expect(updateProfile).not.toHaveBeenCalled();
    });
  });

  describe('password', () => {
    const fillAndSave = (current: string, next: string, confirm: string) => {
      type('Current Password', current);
      type('New Password', next);
      type('Confirm New Password', confirm);
      fireEvent.press(screen.getByLabelText('Update Password'));
    };

    beforeEach(() => fireEvent.press(screen.getByLabelText('Change password')));

    it('changes the password once, then closes and clears the form', async () => {
      let finish: () => void = () => undefined;
      changePassword.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));

      fillAndSave('old-secret', 'new-secret', 'new-secret');
      fireEvent.press(screen.getByLabelText('Update Password'));
      fireEvent(screen.getByLabelText('Confirm New Password'), 'submitEditing');
      finish();

      expect(await screen.findByText(/^Password updated/)).toBeTruthy();
      expect(changePassword).toHaveBeenCalledTimes(1);
      expect(changePassword).toHaveBeenCalledWith('old-secret', 'new-secret');

      fireEvent.press(screen.getByLabelText('Change password'));
      expect(screen.getByLabelText('Current Password').props.value).toBe('');
      expect(screen.getByLabelText('New Password').props.value).toBe('');
    });

    it.each([
      ['', 'new-secret', 'new-secret', 'Enter your current password.'],
      ['old', '1234', '1234', 'New password must be at least 5 characters long.'],
      ['old', 'secret ', 'secret ', 'New password cannot start or end with a space.'],
      ['old', 'new-secret', 'different', 'New passwords do not match.'],
    ])('rejects current %p, new %p, confirm %p', (current, next, confirm, message) => {
      fillAndSave(current, next, confirm);
      expect(screen.getByText(message)).toBeTruthy();
      expect(changePassword).not.toHaveBeenCalled();
    });

    it('flags a mismatch when leaving the confirm field and clears it once fixed', () => {
      type('New Password', 'new-secret');
      type('Confirm New Password', 'new-secre');
      fireEvent(screen.getByLabelText('Confirm New Password'), 'blur');
      expect(screen.getByText('Passwords do not match.')).toBeTruthy();
      type('Confirm New Password', 'new-secret');
      expect(screen.queryByText('Passwords do not match.')).toBeNull();
    });

    it('explains a wrong current password and keeps the form open', async () => {
      changePassword.mockRejectedValue(new HttpStatusError('API Error (403)', 403));
      fillAndSave('wrong', 'new-secret', 'new-secret');
      expect(await screen.findByText('Current password is incorrect.')).toBeTruthy();
      await waitFor(() =>
        expect(screen.getByLabelText('New Password').props.value).toBe('new-secret')
      );
    });

    it('hides passwords until the matching toggle is pressed', () => {
      expect(screen.getByLabelText('New Password').props.secureTextEntry).toBe(true);
      fireEvent.press(screen.getByLabelText('Show new password'));
      expect(screen.getByLabelText('New Password').props.secureTextEntry).toBe(false);
      expect(screen.getByLabelText('Current Password').props.secureTextEntry).toBe(true);
    });
  });
});
