package com.skinsense.api.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.lambda.LambdaClient;
import software.amazon.awssdk.services.lambda.model.InvokeRequest;

import java.util.Map;

/**
 * Invokes the SkinSense ML inference Lambda function.
 *
 * The Lambda runs the model and returns a JSON prediction result.
 * Credentials come from the EC2 instance's IAM role automatically —
 * no keys are stored in the application.
 *
 * The blocking SDK call is offloaded to a bounded thread pool via
 * Schedulers.boundedElastic() so it does not block the event loop.
 */
@Service
public class MlModelService {

    private final LambdaClient lambdaClient;

    @Value("${app.ml-function-name}")
    private String functionName;

    public MlModelService(LambdaClient lambdaClient) {
        this.lambdaClient = lambdaClient;
    }

    /**
     * Sends a base64-encoded image to the Lambda function and returns
     * the prediction result as a plain map.
     *
     * TODO: encode image bytes as base64, build the JSON payload,
     *       invoke the Lambda, and parse the response body.
     */
    public Mono<Map<String, Object>> classify(MultipartFile image) {
        return Mono.fromCallable(() -> {
            // TODO: implement
            // byte[] bytes = image.getBytes();
            // String payload = buildPayload(bytes);
            // InvokeRequest req = InvokeRequest.builder()
            //         .functionName(functionName)
            //         .payload(SdkBytes.fromUtf8String(payload))
            //         .build();
            // var response = lambdaClient.invoke(req);
            // return parseResponse(response.payload().asUtf8String());
            throw new UnsupportedOperationException("ML inference not yet implemented");
        }).subscribeOn(Schedulers.boundedElastic());
    }
}
