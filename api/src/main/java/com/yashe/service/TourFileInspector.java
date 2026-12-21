package com.yashe.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.stereotype.Component;

/** 校验上传的图片 / GLB 文件内容（不修改文件）。 */
@Component
public class TourFileInspector {
    static final int GLB_MAGIC = 0x46546C67;      // "glTF"
    static final int CHUNK_JSON = 0x4E4F534A;     // "JSON"
    private static final long MAX_JSON_CHUNK = 32L * 1024 * 1024;
    private static final Set<String> FORBIDDEN_EXTENSIONS = Set.of(
        "KHR_draco_mesh_compression",
        "EXT_meshopt_compression",
        "KHR_texture_basisu"
    );

    private final ObjectMapper objectMapper;

    public TourFileInspector(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    /** 返回图片 MIME 类型（image/jpeg | image/png | image/webp），无法识别时抛出 400。 */
    public String detectImageContentType(Path file) {
        try (ImageInputStream input = ImageIO.createImageInputStream(file.toFile())) {
            if (input == null) throw invalid("无法读取图片");
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalid("仅支持 jpg / png / webp 图片");
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                if (reader.getWidth(0) <= 0 || reader.getHeight(0) <= 0) throw invalid("图片尺寸无效");
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                return switch (format) {
                    case "jpeg", "jpg" -> "image/jpeg";
                    case "png" -> "image/png";
                    case "webp" -> "image/webp";
                    default -> throw invalid("仅支持 jpg / png / webp 图片");
                };
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw invalid("图片文件损坏或格式不支持");
        }
    }

    /** 校验未压缩、自包含的 glTF 2.0 二进制文件（.glb）。 */
    public void validateGlb(Path file) {
        try (FileChannel channel = FileChannel.open(file, StandardOpenOption.READ)) {
            long size = channel.size();
            if (size < 20) throw invalid("GLB 文件无效");
            ByteBuffer header = ByteBuffer.allocate(20).order(ByteOrder.LITTLE_ENDIAN);
            readFully(channel, header, 0);
            if (header.getInt(0) != GLB_MAGIC) throw invalid("不是有效的 GLB 文件");
            if (header.getInt(4) != 2) throw invalid("仅支持 glTF 2.0 GLB 文件");
            if (Integer.toUnsignedLong(header.getInt(8)) != size) throw invalid("GLB 文件长度不一致，文件可能已损坏");
            long jsonLength = Integer.toUnsignedLong(header.getInt(12));
            if (header.getInt(16) != CHUNK_JSON || jsonLength == 0 || jsonLength > size - 20 || jsonLength > MAX_JSON_CHUNK) {
                throw invalid("GLB 文件结构无效");
            }
            ByteBuffer json = ByteBuffer.allocate((int) jsonLength);
            readFully(channel, json, 20);
            JsonNode gltf = objectMapper.readTree(json.array());
            if (!gltf.path("asset").path("version").asText("").startsWith("2")) {
                throw invalid("仅支持 glTF 2.0 GLB 文件");
            }
            for (String field : new String[]{"extensionsRequired", "extensionsUsed"}) {
                for (JsonNode ext : gltf.path(field)) {
                    if (FORBIDDEN_EXTENSIONS.contains(ext.asText())) {
                        throw invalid("暂不支持压缩模型（" + ext.asText() + "），请导出未压缩的 GLB");
                    }
                }
            }
            for (String field : new String[]{"buffers", "images"}) {
                for (JsonNode item : gltf.path(field)) {
                    if (item.hasNonNull("uri")) {
                        throw invalid("GLB 不能引用外部文件，请在导出时将贴图打包进 GLB");
                    }
                }
            }
        } catch (TourException e) {
            throw e;
        } catch (IOException e) {
            throw invalid("GLB 文件损坏或无法解析");
        }
    }

    private static void readFully(FileChannel channel, ByteBuffer buffer, long position) throws IOException {
        long pos = position;
        while (buffer.hasRemaining()) {
            int read = channel.read(buffer, pos);
            if (read < 0) throw new IOException("unexpected EOF");
            pos += read;
        }
    }

    private static TourException invalid(String message) {
        return new TourException(400, message);
    }
}
