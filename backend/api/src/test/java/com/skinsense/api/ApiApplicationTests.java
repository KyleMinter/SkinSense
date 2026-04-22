package com.skinsense.api;

import org.junit.jupiter.api.Test;

/**
 * Verifies the Spring context loads successfully against a real
 * Postgres container with all Flyway migrations applied.
 *
 * If this passes, the app can start and the schema is valid.
 */
class ApiApplicationTests extends BaseIntegrationTest {

    @Test
    void contextLoads() {
    }
}
