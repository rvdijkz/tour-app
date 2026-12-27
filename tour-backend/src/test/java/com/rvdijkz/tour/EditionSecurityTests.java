package com.rvdijkz.tour;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:edition-security;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect"
})
@ActiveProfiles("prod")
@AutoConfigureMockMvc
class EditionSecurityTests {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void publicReadsAreAnonymousButEditionWritesRemainProtected() throws Exception {
        mockMvc.perform(get("/editions")).andExpect(status().isOk());
        mockMvc.perform(get("/editions/1")).andExpect(status().isOk());
        mockMvc.perform(get("/editions/1/stages/1/results")).andExpect(status().isNotFound());
        mockMvc.perform(get("/editions/1/final-results")).andExpect(status().isNotFound());
        mockMvc.perform(get("/editions/1/entries/1/submitted"))
            .andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(403, 404));
        mockMvc.perform(get("/editions/1/entries/current")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/editions/1/entries/draft")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/editions/1/entries/1/submitted")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/admin/editions")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/admin/editions").with(jwt())).andExpect(status().isForbidden());
    }
}
