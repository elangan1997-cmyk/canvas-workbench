/**
 * Build one llm.prepareCall options object without inventing a reasoning
 * effort the chat model does not support. The plugin used to hardcode
 * `low` for several vision calls; providers such as deepseek-v4.1-flash
 * reject it and return a generic `error` finish. Prefer the effort that
 * reached the task from the chat model selection; omit the field entirely
 * when it is empty so the provider default applies.
 */
export function modelCallOptions(base = {}, ...sources) {
  const options = { ...(base || {}) };
  delete options.reasoningEffort;
  for (const source of [base, ...sources]) {
    if (!source) continue;
    const value = typeof source === 'string' ? source : source.reasoningEffort;
    const effort = String(value || '').trim();
    if (effort) { options.reasoningEffort = effort; break; }
  }
  return options;
}

export function finishFailureText(assembler) {
  const finish = assembler && assembler.finish;
  const failure = finish && finish.failure;
  if (failure) return [failure.code, failure.message].filter(Boolean).join(': ') || String(failure);
  return String((finish && finish.kind) || 'error');
}
