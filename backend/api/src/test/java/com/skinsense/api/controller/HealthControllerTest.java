package com.skinsense.api.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Unit test for HealthController.
 *
 * @WebMvcTest boots only the web layer — no database, no Flyway,
 * runs in milliseconds. This is the right pattern for controller tests.
 *
 * To test a controller that depends on a service, mock the service:
 *
 *   @MockBean
 *   MyService myService;
 *
 *   // configure it in each test:
 *   when(myService.doThing()).thenReturn(someValue);
 */
@WebMvcTest(HealthController.class)
class HealthControllerTest {

    @Autowired
    MockMvc mvc;

    @Test
    void health_returns_200_and_status_up() throws Exception {
        mvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }
}
