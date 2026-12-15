const express = require("express");
const { validateRequest, validateJsonBody } = require("../../config/validation");

class ContractRouter {
    static createRouter(contractManager) {
        const router = express.Router();

        /**
         * GET /all
         * Returns all contracts publicly in the system.
         */
        router.get("/all", async (req, res) => {
            try {
                const contracts = await contractManager.getContracts();
                res.json(contracts);

            } catch (error) {
                console.error("Error fetching contracts:", error);
                res.status(500).json({ error: "Internal server error" });
            }
        });


        /**
         * GET /:id
         * @param {string} id - The ID of the contract to retrieve.
         * Returns a specific contract publicly by its ID.
         */
        router.get("/:id", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const contractId = req.params.id;

            try {
                const contract = await contractManager.getContractById(contractId);
                if(contract) {
                    res.json(contract);
                } else {
                    res.status(404).json({ error: "Contract not found" });
                }

                
            } catch (error) {
                console.error("Error fetching contract:", error);
                res.status(500).json({ error: "Internal server error" });
            }
        })


        /**
         * POST /create
         * @body {Object} body - The contract data to create.
         * Creates a new contract with the provided data.
         */
        router.post("/create", validateJsonBody({
            title: { type: "string", required: true, maxLength: 200 },
            content: { type: "string", required: true, maxLength: 65535 },
        }), async (req, res) => {
            try {
                const newContract = await contractManager.createContract({
                    ...req.body,
                    issuer: req.user.username
                });
                res.status(201).json(newContract);
                
            } catch (error) {
                console.error("Error creating contract:", error);
                res.status(400).json({ error: "Error creating contract" });
            }
        })



        /**
         * DELETE /:id
         * @param {string} id - The ID of the contract to delete.
         * Deletes a specific contract by its ID.
         */
        router.delete("/:id", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const contractId = req.params.id;

            try {
                const contract = await contractManager.getContractById(contractId);
                if (!contract) {
                    return res.status(404).json({ error: "Contract not found" });
                }

                if (contract.issuer !== req.user.username && req.user.role !== 'admin') {
                    return res.status(403).json({ error: "You are not authorized to delete this contract" });
                }

                const isDeleted = await contractManager.deleteContract(contractId);
                if (isDeleted) {
                    res.status(200).json({ message: "Contract deleted successfully" });
                } else {
                    res.status(404).json({ error: "Contract not found" });
                }
                
            } catch (error) {
                console.error("Error deleting contract:", error);
                res.status(500).json({ error: "Internal server error" });
            }
        });

        /**
         * GET /signatures/:signer
         * @param {string} signer - The username of the signer to retrieve signatures for.
         * Returns all signatures for a specific signer.
         */
        router.get("/signatures/:signer", validateRequest({
            params: { signer: { type: "string", required: true, maxLength: 50 } },
        }), async (req, res) => {
            const signer = req.params.signer;

            try {
                if (signer !== req.user.username && req.user.role !== 'admin') {
                    return res.status(403).json({ error: "You are not authorized to view signatures for this signer" });
                }

                const signatures = await contractManager.getContractSignaturesBySigner(signer);
                res.json(signatures);
            } catch (error) {
                console.error("Error fetching contract signatures by signer:", error);
                res.status(500).json({ error: "Internal server error" });
            }
        });


        /**
         * GET /:id/signatures
         * @param {string} id - The ID of the contract to retrieve signatures for.
         * Returns all signatures for a specific contract by its ID.
         */
        router.get("/:id/signatures", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const contractId = req.params.id;

            try {
                const contract = await contractManager.getContractById(contractId);
                if (!contract) {
                    return res.status(404).json({ error: "Contract not found" });
                }
                
                // Check if the user is the issuer of the contract or an admin
                if(contract.issuer !== req.user.username && req.user.role !== 'admin') {
                    return res.status(403).json({ error: "You are not authorized to view signatures for this contract" });
                }

                const signatures = await contractManager.getContractSignaturesByContractId(contractId);
                res.json(signatures);
            } catch (error) {
                console.error("Error fetching contract signatures:", error);
                res.status(500).json({ error: "Internal server error" });
            }
        });


        /**
         * GET /:id/signatures/:signatureId
         * @param {string} id - The ID of the contract.
         * @param {string} signatureId - The ID of the signature to retrieve.
         * Returns a specific signature for a contract by its ID.
         */
        router.get("/:id/signatures/:signatureId", validateRequest({
            params: { 
                id: { type: "identifier" },
                signatureId: { type: "identifier" }
            },
        }), async (req, res) => {
            const contractId = req.params.id;
            const signatureId = req.params.signatureId;

            try {
                const contract = await contractManager.getContractById(contractId);
                if (!contract) {
                    return res.status(404).json({ error: "Contract not found" });
                }

                const signature = await contractManager.getContractSignatureById(signatureId);
                if (!signature || signature.contract_id !== contractId) {
                    return res.status(404).json({ error: "Signature not found for this contract" });
                }

                if(contract.issuer !== req.user.username && req.user.role !== 'admin' && signature.signer !== req.user.username) {
                    return res.status(403).json({ error: "You are not authorized to view this signature" });
                }

                res.json(signature);
            } catch (error) {
                console.error("Error fetching contract signature:", error);
                res.status(500).json({ error: "Internal server error" });
            }
        });



        router.post("/:id/signatures", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                nonEmpty: true,
                fields: { signer: { type: "string", required: true, maxLength: 50 } }
            }
        }), async (req, res) => {
            const contractId = req.params.id;
            const { signer, signed_at } = req.body;

            try {
                const contract = await contractManager.getContractById(contractId);
                if (!contract) {
                    return res.status(404).json({ error: "Contract not found" });
                }

                // Only allow the signer themselves or an admin to add a signature in behalf of the signer
                if((signer && signer !== req.user.username) && req.user.role !== 'admin') {
                    return res.status(403).json({ error: "You are not authorized to add signatures to this contract" });
                }

                const signature = await contractManager.createContractSignature({
                    contract_id: contractId,
                    signer,
                    signed_at
                });
                res.status(201).json(signature);

            } catch (error) {
                if (error.code === "ER_DUP_ENTRY") {
                    return res.status(409).json({ error: "This signer has already signed the contract" });
                }

                console.error("Error creating contract signature:", error);
                res.status(400).json({ error: "Error creating contract signature" });
            }
        });


        return router;
    }
}

module.exports = { ContractRouter };