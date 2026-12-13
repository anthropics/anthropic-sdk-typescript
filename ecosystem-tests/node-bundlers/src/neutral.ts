import Anthropic from '@anthropic-ai/sdk';
import { runCases } from '../shared/cases.js';

const results = await runCases(new Anthropic());
for (const { name, ok, error } of results) console.log(ok ? `ok - ${name}` : `not ok - ${name}\n${error}`);
if (results.some((result) => !result.ok)) throw new Error('some cases failed');
