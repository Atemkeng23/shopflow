package com.shopflow.orders;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@SpringBootTest(properties = "catalog.internal-key=test-key")
@Import(TestcontainersConfiguration.class)
class OrdersApiApplicationTests {

	@Test
	void contextLoads() {
	}

}
