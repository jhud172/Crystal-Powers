package com.crystalpower.website.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name="app.enquirytrace.staging", havingValue="true")
public class EnquiryTraceSchedule {
    private final EnquiryTraceMonitoring monitoring;

    public EnquiryTraceSchedule(EnquiryTraceMonitoring monitoring) { this.monitoring = monitoring; }

    @Scheduled(fixedDelay=15000, initialDelay=15000)
    public void checkFixtures() { monitoring.runDue(); }
}
