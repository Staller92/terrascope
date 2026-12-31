/* один вызов Claude Code: отдельный процесс, отдельный разговор, свои права, свой предел денег.
   Ключи командной строки взяты из https://code.claude.com/docs/en/cli-reference (проверено 31.12.2026, версия 2.1.358) */
import { spawn } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { per, type Config, type Role } from './config.ts';

/* другой исполнитель ролей с теми же ключами: TERRA_CLAUDE=/путь/к/программе */
export const CLAUDE = process.env.TERRA_CLAUDE ?? 'claude';

export interface Ask {
  role: Role;
  prompt: string;
  schema: object;
  /* папка, дальше которой роль не видит */
  cwd: string;
  /* инструменты Claude Code, доступные роли */
  tools: string[];
  /* что разрешено без вопроса: правила вида Edit(/src/view/**) */
  allow: string[];
  deny: string[];
  /* куда ещё можно писать командам, кроме своей папки */
  write?: string[];
}
export interface Answer {
  ok: boolean;
  data: any;
  error: string;
  /* не хватило входа, денег, лимита или связи: виновата не работа, а окружение */
  blocked: boolean;
  cost: number;
  tokens: number;
  seconds: number;
  model: string;
  /* автор может открыть разговор роли: claude --resume <session> */
  session: string;
}
export type Speak = (a: Ask) => Promise<Answer>;

/* роли не видят переменных окружения автора: только нужное для работы и входа */
const PASS = [
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'LANG',
  'LC_ALL',
  'TMPDIR',
  'TERM',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_BASE_URL',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'CLAUDE_CONFIG_DIR',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'NO_PROXY',
  'NODE_EXTRA_CA_CERTS',
  'SSL_CERT_FILE',
  'CHROMIUM_PATH',
];
export const cleanEnv = (env: NodeJS.ProcessEnv = process.env) => ({
  ...Object.fromEntries(PASS.filter((k) => env[k]).map((k) => [k, env[k]])),
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  TERRA_CACHE: join(tmpdir(), 'terra-cache'),
});
const settings = (a: Ask) => ({
  permissions: {
    blockReadsOutsideWorkingDirectories: true,
    blockWritesOutsideWorkingDirectories: true,
    deny: [`Read(/${join(homedir(), '.ssh')}/**)`, 'Read(.env)', 'Read(.env.*)', ...a.deny],
  },
  sandbox: {
    enabled: true,
    /* на Mac песочница есть всегда, на Linux может не хватать bubblewrap */
    failIfUnavailable: process.platform === 'darwin',
    allowUnsandboxedCommands: false,
    filesystem: {
      allowWrite: [join(tmpdir(), 'terra-cache'), ...(a.write ?? [])],
      denyRead: ['~/.ssh', '~/.aws', '~/.config/gh', '~/.npmrc', '~/.netrc'],
    },
    network: { allowedDomains: [], allowLocalBinding: true },
    /* команды, которые запускает роль, ключей входа не видят */
    credentials: {
      envVars: ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN'].map((name) => ({
        name,
        mode: 'deny',
      })),
    },
  },
});
export const argsOf = (a: Ask, c: Config, budget: number) => [
  '-p',
  '--output-format',
  'json',
  '--json-schema',
  JSON.stringify(a.schema),
  '--model',
  per(c.models, a.role),
  '--effort',
  per(c.effort, a.role),
  '--max-budget-usd',
  String(Math.max(0.05, Math.round(budget * 100) / 100)),
  '--max-turns',
  String(per(c.turns, a.role)),
  '--permission-mode',
  'dontAsk',
  '--permission-prompts',
  'none',
  '--setting-sources',
  c.settingSources,
  '--settings',
  JSON.stringify(settings(a)),
  '--strict-mcp-config',
  '--append-system-prompt-file',
  resolve(import.meta.dirname, 'roles', `${a.role}.md`),
  '--tools',
  a.tools.join(','),
  ...(a.allow.length ? ['--allowedTools', ...a.allow] : []),
  '--disallowedTools',
  'mcp__*',
];

/* всё, что делают модели, проходит здесь. alive: можно ли ещё работать */
export const claude =
  (c: Config, budget: (r: Role) => number, stopping: () => boolean): Speak =>
  (a) =>
    new Promise((done) => {
      const t0 = Date.now(),
        model = per(c.models, a.role),
        money = budget(a.role);
      const end = (q: Partial<Answer>) =>
        done({
          ok: false,
          data: null,
          error: '',
          blocked: false,
          cost: 0,
          tokens: 0,
          session: '',
          model,
          seconds: (Date.now() - t0) / 1000,
          ...q,
        });
      if (money < 0.05) return end({ blocked: true, error: 'Кончился разрешённый бюджет' });
      const child = spawn(CLAUDE, argsOf(a, c, money), {
        cwd: a.cwd,
        env: cleanEnv() as any,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '',
        err = '',
        why = '';
      const kill = (text: string) => {
          why = text;
          child.kill('SIGINT');
          setTimeout(() => child.kill('SIGTERM'), 8000).unref();
        },
        late = setTimeout(() => kill('Не уложился во время'), per(c.minutes, a.role) * 60000),
        look = setInterval(() => stopping() && !why && kill('Остановлено автором'), 1500);
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (err += d));
      child.on('error', (e) => {
        clearTimeout(late);
        clearInterval(look);
        end({ blocked: true, error: `Claude Code не запустился: ${e.message}` });
      });
      child.on('close', (code) => {
        clearTimeout(late);
        clearInterval(look);
        end(read(out, err, code, why));
      });
      child.stdin.on('error', () => {});
      child.stdin.end(a.prompt);
    });

/* разбираем ответ. Поля: https://code.claude.com/docs/en/headless#get-structured-output */
export const read = (out: string, err: string, code: number | null, why = ''): Partial<Answer> => {
  let r: any = null;
  try {
    const q = JSON.parse(out);
    r = Array.isArray(q) ? q.filter((m) => m.type === 'result').pop() : q;
  } catch {
    /* ниже покажем, что пришло */
  }
  if (!r)
    return {
      blocked: !why || why.startsWith('Остановлено'),
      error:
        why || `Claude Code ответил непонятно (код ${code}): ${(err || out).trim().slice(0, 400)}`,
    };
  const u = r.usage ?? {},
    base = {
      cost: r.total_cost_usd ?? 0,
      tokens:
        (u.input_tokens ?? 0) +
        (u.output_tokens ?? 0) +
        (u.cache_creation_input_tokens ?? 0) +
        (u.cache_read_input_tokens ?? 0),
      session: r.session_id ?? '',
    };
  if (why) return { ...base, error: why, blocked: why.startsWith('Остановлено') };
  if (r.is_error)
    return {
      ...base,
      blocked: true,
      error: `Claude Code: ${String(r.result ?? r.subtype).slice(0, 400)}`,
    };
  if (r.structured_output === undefined)
    return {
      ...base,
      error: `Нет ответа по форме (${r.subtype}): ${String(r.result ?? '').slice(0, 300)}`,
    };
  return { ...base, ok: true, data: r.structured_output };
};
