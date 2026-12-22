import { notifications } from '@mantine/notifications';

const title = (error: unknown) =>
  error instanceof Error ? error.message : 'Неизвестная ошибка';

export const notify = {
  error(message: string, error?: unknown): void {
    notifications.show({ color: 'red', title: message, message: title(error ?? message), autoClose: 5000 });
  },
  success(message: string): void {
    notifications.show({ color: 'green', message, autoClose: 4000 });
  },
  info(message: string): void {
    notifications.show({ color: 'blue', message, autoClose: 4000 });
  },
};
