import { type ChildProcess, spawn } from "node:child_process";
import { constants } from "node:os";
import { logger } from "@/lib/log";

const log = logger("launcher");

export type LaunchOptions = {
  serverPath: string;
  mailerPath?: string;
  restartDelayMs?: number;
  killAfterMs?: number;
};

export type Launched = {
  stop(signal: NodeJS.Signals): Promise<number>;
  exited: Promise<number>;
};

// Runs the Next server and, when given, the mail worker as child processes.
// A mailer crash restarts the mailer; a server exit ends everything.
export function launch(opts: LaunchOptions): Launched {
  const restartDelayMs = opts.restartDelayMs ?? 5_000;
  const killAfterMs = opts.killAfterMs ?? 4_000;
  let stopping = false;
  let mailer: ChildProcess | undefined;
  let restartTimer: NodeJS.Timeout | undefined;

  const server = start(opts.serverPath);
  const serverCode = exitCode(server);

  const startMailer = (path: string) => {
    mailer = start(path);
    mailer.on("exit", (code, signal) => {
      if (stopping) return;
      log.error(
        { exit: signal ?? code, restartInMs: restartDelayMs },
        "Mail worker exited, restarting",
      );
      restartTimer = setTimeout(() => startMailer(path), restartDelayMs);
    });
  };
  if (opts.mailerPath) startMailer(opts.mailerPath);

  let stopped: Promise<number> | undefined;
  const stopChildren = async (signal: NodeJS.Signals): Promise<number> => {
    stopping = true;
    clearTimeout(restartTimer);
    const live = [server, mailer].filter(isRunning);
    for (const child of live) child.kill(signal);
    const killTimer = setTimeout(() => {
      for (const child of live.filter(isRunning)) child.kill("SIGKILL");
    }, killAfterMs);
    await Promise.all(live.map(exitCode));
    clearTimeout(killTimer);
    return serverCode;
  };
  // Runs once; a second signal waits for the same shutdown.
  const stop = (signal: NodeJS.Signals) => {
    stopped ??= stopChildren(signal);
    return stopped;
  };

  // Resolves only when every child is gone, whoever started the shutdown.
  const exited = serverCode.then(() => stop("SIGTERM"));

  return { stop, exited };
}

function start(path: string): ChildProcess {
  return spawn(process.execPath, [path], { stdio: "inherit" });
}

function isRunning(child: ChildProcess | undefined): child is ChildProcess {
  return !!child && child.exitCode === null && child.signalCode === null;
}

function exitCode(child: ChildProcess): Promise<number> {
  if (!isRunning(child)) return Promise.resolve(codeOf(child));
  return new Promise((resolve) =>
    child.once("exit", () => resolve(codeOf(child))),
  );
}

// A child killed by a signal exits like a shell reports it: 128 + signal number.
function codeOf(child: ChildProcess): number {
  if (child.exitCode !== null) return child.exitCode;
  const signal = child.signalCode;
  return signal ? 128 + constants.signals[signal] : 1;
}
