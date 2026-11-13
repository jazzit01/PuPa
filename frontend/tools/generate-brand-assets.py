"""Resize approved artwork without cropping, repainting, or altering the original.
Run with the backend virtualenv's Python (Pillow is already a runtime dependency).
"""
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'assets'
SOURCE = ASSETS / 'branding/wson-approved-original.png'


def main():
    with Image.open(SOURCE) as original:
        if original.width != original.height:
            raise ValueError('Approved artwork must be square; never crop it silently')
        artwork = original.convert('RGB')
    def resized(size):
        return artwork.resize((size, size), Image.Resampling.LANCZOS)
    def save(image, relative):
        target = ASSETS / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, optimize=True)
    save(resized(1024), 'icon.png')  # Opaque App Store / Expo universal icon.
    save(resized(48), 'favicon.png')
    # Put the ENTIRE square inside Android's central safe circle: 66/108 / sqrt(2).
    # Keep the artist's white border. No generated/reconstructed logo or cutout.
    adaptive = Image.new('RGBA', (1024, 1024), (255, 255, 255, 0))
    logo = resized(440).convert('RGBA')
    adaptive.paste(logo, ((1024 - 440) // 2,) * 2)
    save(adaptive, 'adaptive-icon.png')
    # White canvas and full artwork, with breathing room for Android 12 masks.
    splash = Image.new('RGB', (1024, 1024), 'white')
    splash.paste(resized(660), ((1024 - 660) // 2,) * 2)
    save(splash, 'splash-icon.png')
    for density, size in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
        save(resized(size), f'branding/android/mipmap-{density}/ic_launcher.png')
    # iPhone/iPad notifications, settings, Spotlight, launcher, and App Store.
    for size in [20, 29, 40, 58, 60, 76, 80, 87, 120, 152, 167, 180, 1024]:
        save(resized(size), f'branding/ios/icon-{size}.png')
    print('Generated platform assets; approved source left byte-for-byte unchanged.')


if __name__ == '__main__':
    main()
