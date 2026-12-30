import { useState } from 'react';

export interface Passwords {
  password: string;
  setPassword: (password: string) => void;
  again: string;
  setAgain: (password: string) => void;
  /** The new password; throws if the two do not match. */
  checked: () => string;
}

/** usePasswords holds a new password, typed twice. */
export function usePasswords(): Passwords {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  return {
    password,
    setPassword,
    again,
    setAgain,
    checked: () => {
      if (password !== again) throw new Error('The two passwords are not the same.');
      return password;
    },
  };
}
