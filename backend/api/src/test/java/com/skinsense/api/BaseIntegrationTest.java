package com.skinsense.api;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Base class for integration tests that need a real database.
 *
 * Testcontainers starts a PostgreSQL container once for the whole
 * test suite. Flyway runs all migrations automatically before the
 * first test, so the schema is always up to date.
 *
 * To write a new integration test, extend this class:
 *
 *   class MyServiceTest extends BaseIntegrationTest {
 *       @Autowired MyRepository repo;
 *
 *       @Test
 *       void myTest() { ... }
 *   }
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Testcontainers
public abstract class BaseIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres =
            new PostgreSQLContainer<>("postgres:16-alpine");
}
