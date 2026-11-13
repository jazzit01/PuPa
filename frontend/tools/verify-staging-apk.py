"""Reject a client without a real bundled JS/Hermes asset."""
import sys
from zipfile import ZipFile


def verify(path):
    with ZipFile(path) as apk:
        info = apk.getinfo('assets/index.android.bundle')
        if info.file_size < 100_000 or len(apk.read(info)) != info.file_size:
            raise ValueError('APK has no complete JavaScript/Hermes bundle')
        if not any(name.startswith('lib/arm64-v8a/') for name in apk.namelist()):
            raise ValueError('APK has no ARM64 native libraries')
    print('APK contains a nonempty JavaScript/Hermes bundle and ARM64 libraries.')


if __name__ == '__main__':
    verify(sys.argv[1])
