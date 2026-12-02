"""Make a small copy of a Radiance .hdr lighting file (no extra libraries needed).

The classroom only uses the file for lighting and reflections, never as a visible background,
so a 256x128 copy looks the same and downloads in a fraction of the time.

    python scripts/shrink_hdr.py assets-source/hdri/venice_sunset_1k.hdr public/hdri/venice_sunset_256.v2.hdr 4
"""
import math
import sys


def read_hdr(path):
    data = open(path, "rb").read()
    pos = 0
    header = []
    while True:
        end = data.index(b"\n", pos)
        line = data[pos:end].decode("ascii", "replace")
        pos = end + 1
        if line == "":
            break
        header.append(line)
    if not header or not header[0].startswith("#?"):
        raise ValueError("not a Radiance .hdr file")
    end = data.index(b"\n", pos)
    size = data[pos:end].decode("ascii").split()
    pos = end + 1
    if size[0] != "-Y" or size[2] != "+X":
        raise ValueError(f"unsupported orientation: {' '.join(size)}")
    height, width = int(size[1]), int(size[3])

    rows = []
    for _ in range(height):
        if data[pos] != 2 or data[pos + 1] != 2 or (data[pos + 2] << 8 | data[pos + 3]) != width:
            raise ValueError("only run-length encoded scanlines are supported")
        pos += 4
        channels = []
        for _channel in range(4):
            out = bytearray()
            while len(out) < width:
                count = data[pos]
                pos += 1
                if count > 128:
                    out.extend(data[pos:pos + 1] * (count - 128))
                    pos += 1
                else:
                    out.extend(data[pos:pos + count])
                    pos += count
            channels.append(out)
        row = []
        for x in range(width):
            e = channels[3][x]
            if e == 0:
                row.append((0.0, 0.0, 0.0))
            else:
                scale = math.ldexp(1.0, e - 136)
                row.append((channels[0][x] * scale, channels[1][x] * scale, channels[2][x] * scale))
        rows.append(row)
    return width, height, rows


def to_rgbe(r, g, b):
    top = max(r, g, b)
    if top < 1e-32:
        return 0, 0, 0, 0
    mantissa, exponent = math.frexp(top)
    scale = mantissa * 256.0 / top
    return min(255, int(r * scale)), min(255, int(g * scale)), min(255, int(b * scale)), exponent + 128


def write_hdr(path, width, height, rows):
    out = bytearray(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n")
    out += f"-Y {height} +X {width}\n".encode("ascii")
    for row in rows:
        pixels = [to_rgbe(*p) for p in row]
        out += bytes((2, 2, width >> 8, width & 255))
        for channel in range(4):
            values = bytes(p[channel] for p in pixels)
            for start in range(0, width, 128):          # plain (uncompressed) runs of up to 128 bytes
                chunk = values[start:start + 128]
                out.append(len(chunk))
                out += chunk
    open(path, "wb").write(out)
    return len(out)


def shrink(rows, width, height, factor):
    new_w, new_h = width // factor, height // factor
    area = factor * factor
    small = []
    for y in range(new_h):
        line = []
        for x in range(new_w):
            r = g = b = 0.0
            for dy in range(factor):
                source = rows[y * factor + dy]
                for dx in range(factor):
                    pr, pg, pb = source[x * factor + dx]
                    r += pr
                    g += pg
                    b += pb
            line.append((r / area, g / area, b / area))
        small.append(line)
    return new_w, new_h, small


def main():
    source, target, factor = sys.argv[1], sys.argv[2], int(sys.argv[3])
    width, height, rows = read_hdr(source)
    new_w, new_h, small = shrink(rows, width, height, factor)
    size = write_hdr(target, new_w, new_h, small)
    # Read the result back to make sure it is a valid file with the same overall brightness.
    check_w, check_h, check_rows = read_hdr(target)
    assert (check_w, check_h) == (new_w, new_h)
    def mean(image):
        return sum(sum(p) for row in image for p in row) / (len(image) * len(image[0]) * 3)
    before, after = mean(rows), mean(check_rows)
    print(f"{width}x{height} -> {new_w}x{new_h}, {size} bytes, mean brightness {before:.4f} -> {after:.4f}")
    assert abs(before - after) / before < 0.02, "brightness changed by more than 2%"


if __name__ == "__main__":
    main()
