package com.crystalpower.website.service;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.UUID;

@Service
public class ApprovedAttachmentEmailService {
    public record Outcome(String status) {}

    private final SupportRequestService requests;
    private final InquiryEmailService enquiries;

    public ApprovedAttachmentEmailService(SupportRequestService requests, InquiryEmailService enquiries) {
        this.requests = requests;
        this.enquiries = enquiries;
    }

    public Outcome send(Authentication authentication, UUID request, List<UUID> files) {
        var delivery = requests.claimAttachmentEmail(authentication, request, files);
        if (!delivery.claimed()) return new Outcome(delivery.status());
        boolean accepted = false;
        try {
            enquiries.sendApprovedAttachments(delivery);
            accepted = true;
        } catch (EmailTransport.DeliveryException failure) {
            // The provider may have accepted the message before the response was lost.
        }
        requests.finishAttachmentEmail(delivery, accepted);
        return new Outcome(accepted ? "ACCEPTED" : "UNCONFIRMED");
    }
}
