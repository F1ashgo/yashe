package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class TourFileInspectorTest {
    @TempDir
    Path tempDir;

    private final TourFileInspector inspector = new TourFileInspector(new ObjectMapper());

    private Path write(String name, byte[] bytes) throws Exception {
        Path p = tempDir.resolve(name);
        Files.write(p, bytes);
        return p;
    }

    @Test
    void acceptsMinimalGlb() throws Exception {
        inspector.validateGlb(write("ok.glb", TourTestFiles.validGlb()));
    }

    @Test
    void rejectsNonGlbBytes() throws Exception {
        assertThatThrownBy(() -> inspector.validateGlb(write("bad.glb", "hello world, not a model".getBytes())))
            .isInstanceOf(TourException.class).hasMessageContaining("GLB");
    }

    @Test
    void rejectsDracoCompressedGlb() throws Exception {
        byte[] glb = TourTestFiles.glb(
            "{\"asset\":{\"version\":\"2.0\"},\"extensionsUsed\":[\"KHR_draco_mesh_compression\"],"
                + "\"extensionsRequired\":[\"KHR_draco_mesh_compression\"]}");
        assertThatThrownBy(() -> inspector.validateGlb(write("draco.glb", glb)))
            .isInstanceOf(TourException.class).hasMessageContaining("压缩");
    }

    @Test
    void rejectsExternalReferences() throws Exception {
        byte[] glb = TourTestFiles.glb(
            "{\"asset\":{\"version\":\"2.0\"},\"images\":[{\"uri\":\"texture.png\"}]}");
        assertThatThrownBy(() -> inspector.validateGlb(write("ext.glb", glb)))
            .isInstanceOf(TourException.class).hasMessageContaining("外部文件");
    }

    @Test
    void rejectsTruncatedGlb() throws Exception {
        byte[] glb = TourTestFiles.validGlb();
        byte[] truncated = java.util.Arrays.copyOf(glb, glb.length - 4);
        assertThatThrownBy(() -> inspector.validateGlb(write("cut.glb", truncated)))
            .isInstanceOf(TourException.class);
    }

    @Test
    void detectsPngAndRejectsGarbage() throws Exception {
        assertThat(inspector.detectImageContentType(write("a.png", TourTestFiles.png()))).isEqualTo("image/png");
        assertThatThrownBy(() -> inspector.detectImageContentType(write("b.jpg", new byte[]{1, 2, 3, 4})))
            .isInstanceOf(TourException.class);
    }
}
