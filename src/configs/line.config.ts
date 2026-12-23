import { registerAs } from '@nestjs/config';

export type LineConfig = {
  channelId: string;
  channelSecret: string;
  callbackUrl: string;
  scope: string[];
};

export const lineConfig = registerAs('line', (): LineConfig => {
  const channelId = process.env.LINE_CHANNEL_ID;
  const channelSecret = process.env.LINE_CHANNEL_SECRET;
  const callbackUrl = process.env.LINE_CALLBACK_URL;
  const scope = (process.env.LINE_SCOPE ?? 'profile email')
    .split(/[\s,]+/)
    .filter(Boolean);

  if (!channelId || !channelSecret || !callbackUrl) {
    throw new Error(
      'Missing environment variables for LINE OAuth configurations',
    );
  }

  return {
    channelId,
    channelSecret,
    callbackUrl,
    scope,
  };
});
