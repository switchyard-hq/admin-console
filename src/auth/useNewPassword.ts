import { useState } from 'react';

export interface NewPassword {
  password: string;
  setPassword: (password: string) => void;
  repeated: string;
  setRepeated: (password: string) => void;
  /** The new password; throws if the two do not match. */
  confirmed: () => string;
}

/** useNewPassword holds a new password, typed twice. */
export function useNewPassword(): NewPassword {
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  return {
    password,
    setPassword,
    repeated,
    setRepeated,
    confirmed: () => {
      if (password !== repeated) throw new Error('The two passwords are not the same.');
      return password;
    },
  };
}
