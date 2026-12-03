package com.crystalpower.website.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class DocksFeaturePolicy {
    private static final int COUNT = 78;
    private final JdbcTemplate db;
    private final List<Feature> catalogue;

    public record Feature(int id, String title, String group, String description, boolean experimental) {}
    public record State(int id, Boolean enabled, Boolean experimental) {}
    public record Entry(int id, String title, String group, String description, boolean enabled, boolean experimental) {}
    public record Snapshot(String version, long revision, List<Entry> features) {}

    public DocksFeaturePolicy(JdbcTemplate db, ObjectMapper mapper) throws IOException {
        this.db = db;
        try (var source = new ClassPathResource("docks-features.json").getInputStream()) {
            catalogue = List.copyOf(mapper.readValue(source, new TypeReference<List<Feature>>() {}));
        }
        if (catalogue.size() != COUNT || IntStream.range(0, COUNT).anyMatch(i -> catalogue.get(i).id() != i + 1)) {
            throw new IllegalStateException("The Docks feature catalogue must contain the ordered IDs 1 through 78.");
        }
    }

    public static boolean validVersion(String version) {
        return version != null && version.matches("(0|[1-9][0-9]{0,4})(\\.(0|[1-9][0-9]{0,4})){2}\\.0")
                && !version.startsWith("0.0.")
                && Arrays.stream(version.split("\\.")).mapToInt(Integer::parseInt).allMatch(part -> part <= 65535);
    }

    public Snapshot read(String version) {
        return db.query("""
                SELECT revision, enabled_flags, experimental_flags
                FROM docks_feature_policy WHERE package_version = ?
                """, (row, index) -> snapshot(version, row.getLong(1), row.getString(2), row.getString(3)), version)
                .stream().findFirst().orElseGet(() -> snapshot(version, 0, null, null));
    }

    public Optional<Snapshot> save(String version, long revision, List<State> states) {
        if (revision < 0 || revision == Long.MAX_VALUE || states == null || states.size() != COUNT) {
            throw new IllegalArgumentException("Provide both switches for all 78 features.");
        }
        var byId = new HashMap<Integer, State>();
        for (State state : states) {
            if (state == null || state.id() < 1 || state.id() > COUNT || state.enabled() == null
                    || state.experimental() == null || byId.put(state.id(), state) != null) {
                throw new IllegalArgumentException("Provide both switches for each feature ID exactly once.");
            }
        }
        var enabled = new StringBuilder(COUNT);
        var experimental = new StringBuilder(COUNT);
        for (Feature feature : catalogue) {
            State state = byId.get(feature.id());
            enabled.append(state.enabled() ? '1' : '0');
            experimental.append(state.experimental() ? '1' : '0');
        }
        String enabledFlags = enabled.toString();
        String experimentalFlags = experimental.toString();
        if (revision == 0) {
            try {
                db.update("""
                        INSERT INTO docks_feature_policy(package_version, revision, enabled_flags, experimental_flags)
                        VALUES (?, 1, ?, ?)
                        """, version, enabledFlags, experimentalFlags);
            } catch (DuplicateKeyException conflict) {
                return Optional.empty();
            }
        } else if (db.update("""
                UPDATE docks_feature_policy SET revision = revision + 1, enabled_flags = ?, experimental_flags = ?
                WHERE package_version = ? AND revision = ?
                """, enabledFlags, experimentalFlags, version, revision) != 1) {
            return Optional.empty();
        }
        return Optional.of(snapshot(version, revision + 1, enabledFlags, experimentalFlags));
    }

    private Snapshot snapshot(String version, long revision, String enabled, String experimental) {
        return new Snapshot(version, revision, catalogue.stream().map(feature -> {
            int position = feature.id() - 1;
            return new Entry(feature.id(), feature.title(), feature.group(), feature.description(),
                    enabled == null || enabled.charAt(position) == '1',
                    experimental == null ? feature.experimental() : experimental.charAt(position) == '1');
        }).toList());
    }
}
