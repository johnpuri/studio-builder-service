# 🏗️ Studio Builder Service
> **Astro SSG Concept Builder Powered by OpenCode Go DeepSeek V4.1**  
> GitHub Repository: [github.com/johnpuri/studio-builder-service](https://github.com/johnpuri/studio-builder-service)

---

## 🎯 Role in Microservices Topology
The **Builder Service** compiles lightning-fast, high-converting 1-page mobile websites using battle-tested **Astro SSG templates**.
1. Receives ground-truth business facts (Hours, Address, Phone, Services).
2. Sends facts to local OpenCode Go DeepSeek V4.1 Flash ($100 tier via LiteLLM `http://172.17.0.1:4000/v1`).
3. Generates a strict, typed `ConceptSpec` JSON.
4. Injects props into the target vertical Astro template (`restaurant-fast`, `salon-booker`, `dental-emergency`, `contractor-dispatch`).
5. Compiles 100% static HTML & CSS in < 500ms with zero runtime JavaScript.
6. Emits `build-complete` event for the Capture Service to screenshot the After state.
