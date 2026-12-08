/** Serializable results shared by application command services. */
export type CommandFailureStatus = 'rejected' | 'invalid-target' | 'invalid-entity' |
  'unsupported-action' | 'missing-capability' | 'unavailable-resource';

export type CommandResult<T> =
  | { status: 'accepted'; value: T; message: string }
  | { status: CommandFailureStatus; message: string };

export function accepted<T>(value: T, message: string): CommandResult<T> {
  return { status: 'accepted', value, message };
}

export function rejected(status: CommandFailureStatus, message: string): CommandResult<never> {
  return { status, message };
}
