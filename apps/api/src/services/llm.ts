import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';

export const anthropic = new Anthropic({ apiKey: config.anthropicKey || 'missing' });
export const rewriteModel = process.env.ANTHROPIC_FAST_MODEL ?? 'claude-haiku-5-5';
