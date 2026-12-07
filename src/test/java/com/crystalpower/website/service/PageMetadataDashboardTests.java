package com.crystalpower.website.service;

import com.crystalpower.website.web.SpaController;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PageMetadataDashboardTests {
    private final PageMetadataService metadata = new PageMetadataService(mock(ProjectService.class),
            mock(PublicPrivacyService.class), mock(DocksTerms.class), "https://example.invalid");
    private final org.springframework.test.web.servlet.MockMvc mvc =
            MockMvcBuilders.standaloneSetup(new SpaController(metadata)).build();

    @Test
    void knownDashboardDirectLinksRemainPrivatePages() throws Exception {
        for (String suffix : new String[]{"", "/docks", "/hub", "/billing", "/account"}) {
            mvc.perform(get("/account/dashboard" + suffix))
                        .andExpect(status().isOk())
                        .andExpect(header().string("X-Robots-Tag", "noindex, nofollow"))
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().string(containsString("<title>Product dashboard | Crystal Powers</title>")))
                        .andExpect(content().string(containsString("<meta name=\"robots\" content=\"noindex, nofollow\"")));
        }
    }

    @Test
    void unknownDashboardPathsRemainMissingAndNoindex() throws Exception {
        for (String path : new String[]{"/account/dashboard/unknown-route", "/account/dashboard/billing/unknown-route",
                "/account/dashboard/account/unknown-route", "/account/dashboard-other"}) {
            mvc.perform(get(path)).andExpect(status().isNotFound())
                    .andExpect(header().string("X-Robots-Tag", "noindex, nofollow"))
                    .andExpect(content().string(containsString("<title>Page not found | Crystal Powers</title>")))
                    .andExpect(content().string(containsString("<meta name=\"robots\" content=\"noindex, nofollow\"")));
        }
    }
}
