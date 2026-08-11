import os


_original_unlink = os.unlink


def _unlink_ignoring_windows_stdin_lock(path, *args, **kwargs):
    try:
        return _original_unlink(path, *args, **kwargs)
    except PermissionError:
        # genlayer-test direct mode temporarily maps stdin to a temp file.
        # On Windows that fd can still be locked at unlink time; the test
        # logic is unaffected and the OS cleans the temp file later.
        return None


os.unlink = _unlink_ignoring_windows_stdin_lock
