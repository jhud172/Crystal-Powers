package com.crystalpower.website.service;

import com.crystalpower.website.dto.ContactForm;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.util.UriUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@Service
public class InquiryEmailService {

    private final EmailTransport transport;
    private final String recipientAddress;
    private final String supportAddress;
    private final String salesAddress;
    private final String generalAddress;

    public InquiryEmailService(EmailTransport transport, String recipientAddress) {
        this(transport, recipientAddress, "", "", "");
    }

    @org.springframework.beans.factory.annotation.Autowired
    public InquiryEmailService(EmailTransport transport, @Value("${app.mail.to}") String recipientAddress,
            @Value("${app.mail.support-to:}") String supportAddress,
            @Value("${app.mail.sales-to:}") String salesAddress,
            @Value("${app.mail.general-to:}") String generalAddress) {
        this.transport = transport;
        this.recipientAddress = recipientAddress;
        this.supportAddress = supportAddress;
        this.salesAddress = salesAddress;
        this.generalAddress = generalAddress;
    }

    private String recipient(String intent) {
        String address = switch (intent == null ? "" : intent) {
            case "support" -> supportAddress;
            case "website", "app", "system" -> salesAddress;
            case "general" -> generalAddress;
            default -> "";
        };
        return StringUtils.hasText(address) ? address.trim() : recipientAddress;
    }

    public void sendInquiry(ContactForm form, MultipartFile[] referenceFiles, String sourceLabel) {
        deliver(form, referenceFiles, sourceLabel, null, List.of(), null);
    }
    public void sendInquiry(ContactForm form, MultipartFile[] referenceFiles, String sourceLabel, String idempotencyKey) {
        deliver(form, referenceFiles, sourceLabel, idempotencyKey, List.of(), null);
    }
    public void sendSavedInquiry(ContactForm form, String sourceLabel, UUID request, List<String> savedFilenames) {
        deliver(form, null, sourceLabel, "enquiry-" + request, savedFilenames, request);
    }

    private void deliver(ContactForm form, MultipartFile[] referenceFiles, String sourceLabel, String idempotencyKey,
                         List<String> savedFilenames, UUID request) {
        try {
            List<EmailTransport.Attachment> attachments = new ArrayList<>();
            for (MultipartFile file : getPopulatedFiles(referenceFiles)) {
                attachments.add(new EmailTransport.Attachment(file.getOriginalFilename(), file.getContentType(), file.getBytes()));
            }
            var product = product(form.getIntent(), form.getWebsiteAddress());
            var message = new EmailTransport.Message(recipient(form.getIntent()), form.getEmail().trim(),
                    subject(form), buildHtmlBody(form, sourceLabel, referenceFiles, savedFilenames, request), attachments, product);
            if (idempotencyKey == null) transport.send(message); else transport.send(message, idempotencyKey);
        } catch (EmailTransport.DeliveryException | IOException exception) {
            throw new InquiryEmailException("Your enquiry could not be delivered right now. Please try again later.", exception);
        }
    }
    private String subject(ContactForm form) {
        if (isDocksEnquiry(form)) return "Crystal Docks support request";
        return switch (valueOrEmpty(form.getIntent())) {
            case "app" -> "App enquiry";
            case "system" -> "System enquiry";
            case "general" -> "General enquiry";
            case "support" -> "Support request";
            default -> "Website enquiry";
        };
    }

    private boolean isDocksEnquiry(ContactForm form) {
        // The Docks support form fills this canonical URL in the existing support payload.
        return product(form.getIntent(), form.getWebsiteAddress()) == EmailTransport.Product.DOCKS;
    }

    static EmailTransport.Product product(String intent, String websiteAddress) {
        return "support".equals(intent) && websiteAddress != null
                && "https://crystal-powers.com/docks".equalsIgnoreCase(websiteAddress.strip())
                ? EmailTransport.Product.DOCKS : EmailTransport.Product.CRYSTAL_POWERS;
    }

    void sendApprovedAttachments(SupportRequestService.AttachmentEmail delivery) {
        var filenames = new StringBuilder("<ul class=\"cp-file-list\">");
        for (var file : delivery.files()) filenames.append("<li>").append(escape(file.filename())).append("</li>");
        filenames.append("</ul>");
        String body = """
                <h1>Approved support attachments</h1>
                <p>The support team approved these files after scanning. The originals are attached to this email.</p>
                %s
                <div class="cp-section"><h2>Attached files</h2>%s</div>
                <p class="cp-note"><a href="https://crystal-powers.com/team">Open the team workspace</a> for the request and its previews.</p>
                """.formatted(EmailContent.requestReference(delivery.request()), filenames);
        var message = new EmailTransport.Message(recipient(delivery.intent()), null,
                "Approved support attachments", body, delivery.files(), delivery.product());
        transport.send(message, "support-attachments-" + delivery.id());
    }

    private String buildHtmlBody(ContactForm form, String sourceLabel, MultipartFile[] referenceFiles,
                                 List<String> savedFilenames, UUID request) {
        List<String> additions = getSelectedAdditions(form);
        List<MultipartFile> attachments = getPopulatedFiles(referenceFiles);

        var html = new StringBuilder("<h1>").append(escape(subject(form))).append("</h1>")
                .append("<p>Submitted via the ").append(escape(isDocksEnquiry(form) ? "Docks support form" : sourceLabel))
                .append(". Reply to this email to contact the sender.</p>");
        html.append(textSection("Message", form.getMessage()));
        html.append(section("Contact details", rows(
                row("Name", buildFullName(form)),
                row("Email", form.getEmail()),
                optionalRow("Phone number", form.getPhoneNumber()),
                row("Preferred contact", form.getPreferredContactPoint())
        )));

        if (StringUtils.hasText(form.getProjectInterest())) html.append(textSection("Project interest", form.getProjectInterest()));
        if ("website".equals(form.getIntent())) html.append(section("Project scope", rows(
                row("Package", packageLabel(form.getPackageSelection())),
                row("Maintenance", maintenanceLabel(form.getMaintenanceSelection())),
                row("Additions", additions.isEmpty() ? "No additions selected" : String.join(", ", additions)),
                row("Custom additions", defaultText(form.getOtherAdditions()))
        )));

        if ("support".equals(form.getIntent())) {
            if (!isDocksEnquiry(form) && StringUtils.hasText(form.getWebsiteAddress())) {
                html.append(section("Support details", row("Website address", form.getWebsiteAddress())));
            }
            if (StringUtils.hasText(form.getExpectedResult())) html.append(textSection("Expected result", form.getExpectedResult()));
            if (StringUtils.hasText(form.getReproductionSteps())) html.append(textSection("Steps to reproduce", form.getReproductionSteps()));
        }
        if (StringUtils.hasText(form.getExtraInformation())) html.append(textSection("Extra information", form.getExtraInformation()));

        if (request != null) {
            var files = new StringBuilder("<ul class=\"cp-file-list\">");
            for (String filename : savedFilenames) files.append("<li>").append(escape(filename)).append("</li>");
            files.append("</ul><p>The files are stored in the private support workspace. Preview or download them there once they are cleared for access.</p>")
                 .append("<p><a href=\"https://crystal-powers.com/team\">Open the team workspace</a></p>")
                 .append(EmailContent.requestReference(request));
            html.append(section("Reference files", files.toString()));
        } else if (!attachments.isEmpty()) {
            html.append(section("Attachments", row("Files", joinAttachmentNames(attachments))));
        }
        return html.toString();
    }

    private String section(String title, String body) {
        return "<div class=\"cp-section\"><h2>" + escape(title) + "</h2>" + body + "</div>";
    }

    private String rows(String... rows) {
        return String.join("", rows);
    }

    private String row(String label, String value) {
        return "<div class=\"cp-row\"><span class=\"cp-label\">" + escape(label) + ":</span> "
                + ("Email".equals(label) ? emailLink(value) : escape(defaultText(value))) + "</div>";
    }

    private String optionalRow(String label, String value) {
        return StringUtils.hasText(value) ? row(label, value) : "";
    }

    private String textSection(String title, String value) {
        return section(title, escape(defaultText(value))
                .replace("\r\n", "\n").replace("\r", "\n").replace("\n", "<br>"));
    }

    private String buildFullName(ContactForm form) {
        return String.join(" ",
                valueOrEmpty(form.getFirstName()),
                valueOrEmpty(form.getLastName()))
                .trim();
    }

    private List<String> getSelectedAdditions(ContactForm form) {
        List<String> additions = new ArrayList<>();

        if (StringUtils.hasText(form.getSelectedAdditions())) {
            additions.addAll(Arrays.stream(form.getSelectedAdditions().split("\\|"))
                    .map(String::trim)
                    .filter(StringUtils::hasText)
                    .filter(value -> !"Other".equalsIgnoreCase(value))
                    .toList());
        }

        if (StringUtils.hasText(form.getOtherAdditions())) {
            additions.addAll(Arrays.stream(form.getOtherAdditions().split("\\r?\\n"))
                    .map(String::trim)
                    .filter(StringUtils::hasText)
                    .toList());
        }

        return additions;
    }

    private List<MultipartFile> getPopulatedFiles(MultipartFile[] referenceFiles) {
        if (referenceFiles == null || referenceFiles.length == 0) {
            return List.of();
        }

        return Arrays.stream(referenceFiles)
                .filter(file -> file != null && !file.isEmpty())
                .toList();
    }

    private String joinAttachmentNames(List<MultipartFile> files) {
        return files.stream()
                .map(file -> StringUtils.hasText(file.getOriginalFilename()) ? file.getOriginalFilename().trim() : "reference-upload")
                .reduce((left, right) -> left + ", " + right)
                .orElse("No files attached");
    }

    private String emailLink(String value) {
        if (!StringUtils.hasText(value)) return escape(value);
        String address = UriUtils.encode(value.trim(), StandardCharsets.UTF_8).replace("%40", "@");
        return "<a href=\"mailto:" + escape(address) + "\">" + escape(value) + "</a>";
    }
    // Keep the established API values; match the titles shown by the website.
    private String packageLabel(String value) {
        return switch (valueOrEmpty(value)) {
            case "Basic" -> "Starter site foundation";
            case "Starter" -> "Stronger business presence";
            case "Standard" -> "Balanced premium build";
            case "Experienced" -> "Advanced business structure";
            case "Multi Grade" -> "Larger custom scope";
            case "Custom Quote" -> "Tailored project scope";
            default -> defaultText(value);
        };
    }

    private String maintenanceLabel(String value) {
        return switch (valueOrEmpty(value)) {
            case "Basic Maintenance" -> "Essential coverage";
            case "Standard Maintenance" -> "Ongoing updates";
            case "Premium Maintenance" -> "Priority support";
            default -> defaultText(value);
        };
    }

    private String escape(String value) {
        return HtmlUtils.htmlEscape(defaultText(value));
    }

    private String defaultText(String value) {
        return StringUtils.hasText(value) ? value.trim() : "Not provided";
    }

    private String valueOrEmpty(String value) {
        return StringUtils.hasText(value) ? value.trim() : "";
    }

    public static class InquiryEmailException extends RuntimeException {
        public InquiryEmailException(String message) {
            super(message);
        }

        public InquiryEmailException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
