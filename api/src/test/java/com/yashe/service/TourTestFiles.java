package com.yashe.service;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;

/** 测试用的最小 GLB / 图片生成工具。 */
final class TourTestFiles {
    private TourTestFiles() {}

    static byte[] glb(String json) {
        byte[] raw = json.getBytes(StandardCharsets.UTF_8);
        int padded = (raw.length + 3) & ~3;
        int total = 12 + 8 + padded;
        ByteBuffer buf = ByteBuffer.allocate(total).order(ByteOrder.LITTLE_ENDIAN);
        buf.putInt(TourFileInspector.GLB_MAGIC);
        buf.putInt(2);
        buf.putInt(total);
        buf.putInt(padded);
        buf.putInt(TourFileInspector.CHUNK_JSON);
        buf.put(raw);
        for (int i = raw.length; i < padded; i++) buf.put((byte) ' ');
        return buf.array();
    }

    static byte[] validGlb() {
        return glb("{\"asset\":{\"version\":\"2.0\"},\"scenes\":[{\"nodes\":[]}],\"scene\":0}");
    }

    static byte[] png() {
        try {
            BufferedImage img = new BufferedImage(8, 6, BufferedImage.TYPE_INT_RGB);
            img.setRGB(1, 1, 0xd4a373);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "png", out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static final String MINIMAL_CONFIG = """
        {"version":1,
         "rooms":[{"key":"overview","label":"全景"},{"key":"living","label":"客厅"}],
         "povs":{"overview":[{"id":"bird","name":"鸟瞰","pos":[5,9,12],"target":[1,0,3],"isBird":true}],
                 "living":[{"id":"sofa","name":"沙发","pos":[2,1,4],"target":[4,1,4]}]},
         "hotspots":[{"povId":"sofa","label":"坐沙发","pos":[2,1,4]}],
         "guidedTourSeq":["sofa","bird"]}
        """;

    static final String CONFIG_WITH_PHOTO = """
        {"version":1,
         "rooms":[{"key":"overview","label":"全景"}],
         "povs":{"overview":[{"id":"bird","name":"鸟瞰","pos":[5,9,12],"target":[1,0,3],"isBird":true}]},
         "roomPhotos":[{"assetKey":"living.png","label":"客厅实景","room":"overview"}]}
        """;
}
