/* не даёт править закрытые файлы. Claude Code вызывает его перед каждой правкой */
import { lockOf } from '../../tools/locks-lib.mjs';

let raw = '';
for await (const c of process.stdin) raw += c;
const input = JSON.parse(raw || '{}').tool_input ?? {};
const path = input.file_path ?? input.notebook_path;
const lock = path ? lockOf(path) : null;
if (lock) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Файл закрыт замком «${lock.id}» с ${lock.since}: автору это нравится («${lock.words}»). Не обходи замок другим способом. Если без правки не обойтись, объясни автору почему и предложи открыть: npm run unlock -- ${lock.id} "<зачем>"`,
      },
    }),
  );
}
