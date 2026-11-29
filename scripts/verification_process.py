"""Run a verifier command with bounded cleanup of its process tree."""
import os
import signal
import subprocess


def run_command(command, *, cwd=None, env=None, timeout):
    options = {"cwd": cwd, "env": env, "text": True,
               "stdout": subprocess.PIPE, "stderr": subprocess.PIPE}
    if os.name == "nt":
        options["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        options["start_new_session"] = True
    process = subprocess.Popen(command, **options)
    drained = False
    try:
        stdout, stderr = process.communicate(timeout=timeout)
        drained = True
    except BaseException as error:
        # subprocess.run(timeout=...) kills only its direct child. Go can
        # leave git/compiler/test descendants running and holding pipes open.
        # Stop only this command's tree, including on a keyboard interrupt.
        try:
            if os.name == "nt":
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               timeout=10, check=False)
            else:
                os.killpg(process.pid, signal.SIGKILL)
        except (OSError, subprocess.TimeoutExpired):
            pass
        if process.poll() is None:
            process.kill()
        try:
            stdout, stderr = process.communicate(timeout=10)
            drained = True
        except subprocess.TimeoutExpired as cleanup_error:
            raise RuntimeError("command descendants kept output pipes open after termination") from cleanup_error
        if isinstance(error, subprocess.TimeoutExpired):
            error.output, error.stderr = stdout, stderr
        raise
    finally:
        if process.poll() is None:
            process.kill()
        process.wait(timeout=10)
        # A Windows communicate() reader can still own the pipe lock if tree
        # termination failed. Do not block forever trying to close that pipe;
        # the explicit cleanup error aborts verification instead of retrying.
        if drained:
            process.stdout.close()
            process.stderr.close()
    return subprocess.CompletedProcess(command, process.returncode, stdout, stderr)
