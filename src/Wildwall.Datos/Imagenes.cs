namespace Wildwall.Datos;

/// <summary>Valida imágenes por contenido (firma y dimensiones del encabezado), nunca por la extensión.</summary>
internal static class Imagenes
{
    public const long MaxBytes = 8 * 1024 * 1024;
    public const int MaxLado = 4096;

    /// <summary>"png", "webp" o "jpg" según la extensión (con punto), o null.</summary>
    public static string? TipoPorExtension(string ext) => ext.ToLowerInvariant() switch
    {
        ".png" => "png",
        ".webp" => "webp",
        ".jpg" or ".jpeg" => "jpg",
        _ => null,
    };

    public static bool EsExtensionImagen(string ext) => TipoPorExtension(ext) != null;

    /// <summary>Archivo de imagen válido: firma que coincide, tamaño y dimensiones dentro de los topes.</summary>
    public static bool Valida(string ruta, string ext, int maxLado = MaxLado)
    {
        try
        {
            var tipo = TipoPorExtension(ext);
            if (tipo is null || new FileInfo(ruta).Length is > MaxBytes or 0) return false;
            using var f = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.Read);
            return Dimensiones(f, tipo, out var w, out var h) && w <= maxLado && h <= maxLado;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
    }

    public static bool Dimensiones(Stream s, string tipo, out int ancho, out int alto)
    {
        ancho = alto = 0;
        try
        {
            var ok = tipo switch { "png" => Png(s, out ancho, out alto), "webp" => Webp(s, out ancho, out alto), "jpg" => Jpeg(s, out ancho, out alto), _ => false };
            return ok && ancho > 0 && alto > 0;
        }
        catch (EndOfStreamException) { return false; }
    }

    static byte[] Leer(Stream s, int n)
    {
        var b = new byte[n];
        s.ReadExactly(b);
        return b;
    }

    static bool Png(Stream s, out int w, out int h)
    {
        w = h = 0;
        var b = Leer(s, 24);
        ReadOnlySpan<byte> firma = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        if (!b.AsSpan(0, 8).SequenceEqual(firma) || b[12] != 'I' || b[13] != 'H' || b[14] != 'D' || b[15] != 'R') return false;
        w = (int)(((uint)b[16] << 24) | ((uint)b[17] << 16) | ((uint)b[18] << 8) | b[19]);
        h = (int)(((uint)b[20] << 24) | ((uint)b[21] << 16) | ((uint)b[22] << 8) | b[23]);
        return w > 0 && h > 0;
    }

    static bool Webp(Stream s, out int w, out int h)
    {
        w = h = 0;
        var b = Leer(s, 30);
        if (b[0] != 'R' || b[1] != 'I' || b[2] != 'F' || b[3] != 'F' || b[8] != 'W' || b[9] != 'E' || b[10] != 'B' || b[11] != 'P') return false;
        var fourcc = System.Text.Encoding.ASCII.GetString(b, 12, 4);
        switch (fourcc)
        {
            case "VP8X":
                w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
                h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
                return true;
            case "VP8L":
                if (b[20] != 0x2F) return false;
                var bits = (uint)(b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24));
                w = (int)(bits & 0x3FFF) + 1;
                h = (int)((bits >> 14) & 0x3FFF) + 1;
                return true;
            case "VP8 ":
                if (b[23] != 0x9D || b[24] != 0x01 || b[25] != 0x2A) return false;
                w = (b[26] | (b[27] << 8)) & 0x3FFF;
                h = (b[28] | (b[29] << 8)) & 0x3FFF;
                return true;
            default:
                return false;
        }
    }

    static bool Jpeg(Stream s, out int w, out int h)
    {
        w = h = 0;
        var cab = Leer(s, 3);
        if (cab[0] != 0xFF || cab[1] != 0xD8 || cab[2] != 0xFF) return false;
        s.Seek(-1, SeekOrigin.Current); // el 0xFF del primer marcador
        for (var vueltas = 0; vueltas < 200; vueltas++)
        {
            int m;
            do { m = s.ReadByte(); if (m < 0) return false; } while (m != 0xFF);
            do { m = s.ReadByte(); if (m < 0) return false; } while (m == 0xFF);
            if (m is 0xD8 or 0x01 or >= 0xD0 and <= 0xD7) continue;
            var l = Leer(s, 2);
            var largo = (l[0] << 8) | l[1];
            if (largo < 2) return false;
            var esSof = m is >= 0xC0 and <= 0xCF && m is not (0xC4 or 0xC8 or 0xCC);
            if (esSof)
            {
                if (largo < 7) return false;
                var d = Leer(s, 5);
                h = (d[1] << 8) | d[2];
                w = (d[3] << 8) | d[4];
                return true;
            }
            if (m == 0xDA) return false; // empezó la imagen sin encontrar dimensiones
            s.Seek(largo - 2, SeekOrigin.Current);
        }
        return false;
    }
}
