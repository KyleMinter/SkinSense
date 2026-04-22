package com.skinsense.api.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.reactive.function.client.WebClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.lambda.LambdaClient;

@Configuration
public class AwsConfig {

    @Value("${AWS_REGION:us-east-1}")
    private String awsRegion;

    /**
     * Lambda client — credentials come from the EC2 instance IAM role
     * via the default credential provider chain. No keys required.
     */
    @Bean
    public LambdaClient lambdaClient() {
        return LambdaClient.builder()
                .region(Region.of(awsRegion))
                .build();
    }

    /**
     * WebClient for the ingestion sidecar container.
     */
    @Bean("ingestionWebClient")
    public WebClient ingestionWebClient(
            @Value("${app.ingestion-url}") String baseUrl) {
        return WebClient.builder().baseUrl(baseUrl).build();
    }
}
