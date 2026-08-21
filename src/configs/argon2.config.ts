import { registerAs } from '@nestjs/config';

export type Argon2Config = {
  memoryCost: number;
  timeCost: number;
  parallelism: number;
};

export const argon2Config = registerAs('argon2', (): Argon2Config => {
  const memoryCostNum = process.env.MEMORY_COST_NUM?.trim()
    ? Number.parseInt(process.env.MEMORY_COST_NUM.trim(), 10)
    : 2;
  const memoryCostExp = process.env.MEMORY_COST_EXP?.trim()
    ? Number.parseInt(process.env.MEMORY_COST_EXP.trim(), 10)
    : 16;
  const timeCost = process.env.TIME_COST
    ? Number.parseInt(process.env.TIME_COST.trim(), 10)
    : 3;
  const parallelism = process.env.PARALLELISM
    ? Number.parseInt(process.env.PARALLELISM.trim(), 10)
    : 4;

  if (!Number.isFinite(memoryCostNum) || memoryCostNum <= 0) {
    throw new Error('Invalid environment variable: MEMORY_COST');
  }

  if (!Number.isFinite(memoryCostExp) || memoryCostExp <= 0) {
    throw new Error('Invalid environment variable: MEMORY_COST_LOG');
  }

  if (!Number.isFinite(timeCost) || timeCost <= 0) {
    throw new Error('Invalid environment variable: TIME_COST');
  }

  if (!Number.isFinite(parallelism) || parallelism <= 0) {
    throw new Error('Invalid environment variable: PARALLELISM');
  }

  const memoryCost = memoryCostNum ** memoryCostExp;

  return {
    memoryCost,
    timeCost,
    parallelism,
  };
});
