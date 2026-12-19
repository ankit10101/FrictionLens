"""Configuration and Azure AI Foundry Entra ID model factory."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Literal

from azure.identity import DefaultAzureCredential
from dotenv import load_dotenv
from langchain_azure_ai.chat_models import (
    AzureAIAnthropicChatModel,
    AzureAIOpenAIApiChatModel,
)
from langchain_core.language_models.chat_models import BaseChatModel
from pydantic import BaseModel, Field


class Settings(BaseModel):
    """Runtime settings loaded from environment variables."""

    azure_ai_project_endpoint: str = Field(
        description="Azure AI Foundry project endpoint URL."
    )
    azure_ai_model_deployment_name: str = Field(
        description="Model deployment name in Azure AI Foundry."
    )
    azure_ai_model_family: Literal["openai", "anthropic"] = Field(
        default="openai",
        description="Model family deployed in Azure AI Foundry.",
    )
    azure_playwright_workspace_mcp_url: str | None = Field(
        default=None,
        description="Full remote MCP URL for Azure Playwright Workspaces.",
    )
    azure_playwright_region: str | None = Field(
        default=None,
        description="Azure region for Playwright Workspaces (used if full URL is omitted).",
    )
    azure_playwright_workspace_id: str | None = Field(
        default=None,
        description="Azure Playwright Workspace ID (used if full URL is omitted).",
    )
    playwright_service_access_token: str = Field(
        description="Playwright Workspaces Service Access Token sent in the x-api-key header."
    )
    runs_root: Path = Field(
        default=Path("./runs"),
        description="Base directory where per-run FilesystemBackend folders are stored.",
    )
    default_num_personas: int = Field(default=4, ge=1, le=20)
    max_concurrency: int = Field(default=2, ge=1, le=10)
    persona_recursion_limit: int = Field(default=45, ge=10, le=200)
    mcp_tool_timeout_seconds: float = Field(default=90.0, ge=5.0, le=300.0)
    persona_timeout_seconds: float = Field(default=360.0, ge=30.0, le=1800.0)

    def resolve_playwright_mcp_url(self) -> str:
        """Resolve the Azure Playwright Workspaces remote MCP server URL."""
        if self.azure_playwright_workspace_mcp_url:
            return self.azure_playwright_workspace_mcp_url.strip()
        if self.azure_playwright_region and self.azure_playwright_workspace_id:
            region = self.azure_playwright_region.strip()
            workspace_id = self.azure_playwright_workspace_id.strip()
            return (
                f"https://{region}.mcp.playwright.microsoft.com"
                f"/playwrightworkspaces/{workspace_id}/mcp"
            )
        raise ValueError(
            "Configure AZURE_PLAYWRIGHT_WORKSPACE_MCP_URL or both "
            "AZURE_PLAYWRIGHT_REGION and AZURE_PLAYWRIGHT_WORKSPACE_ID."
        )


def load_settings() -> Settings:
    """Load settings from `.env` (if present) and environment variables."""
    load_dotenv()
    project_endpoint = os.getenv("AZURE_AI_PROJECT_ENDPOINT", "").strip()
    deployment_name = os.getenv("AZURE_AI_MODEL_DEPLOYMENT_NAME", "").strip()
    if not project_endpoint:
        raise ValueError("AZURE_AI_PROJECT_ENDPOINT environment variable is required.")
    if not deployment_name:
        raise ValueError("AZURE_AI_MODEL_DEPLOYMENT_NAME environment variable is required.")

    access_token = (
        os.getenv("PLAYWRIGHT_SERVICE_ACCESS_TOKEN", "").strip()
        or os.getenv("AZURE_PLAYWRIGHT_ACCESS_TOKEN", "").strip()
        or os.getenv("AZURE_PLAYWRIGHT_WORKSPACE_ACCESS_TOKEN", "").strip()
    )
    if not access_token:
        raise ValueError("PLAYWRIGHT_SERVICE_ACCESS_TOKEN environment variable is required.")

    family_raw = os.getenv("AZURE_AI_MODEL_FAMILY", "openai").strip().lower()
    if family_raw not in ("openai", "anthropic"):
        raise ValueError("AZURE_AI_MODEL_FAMILY must be 'openai' or 'anthropic'.")

    return Settings(
        azure_ai_project_endpoint=project_endpoint,
        azure_ai_model_deployment_name=deployment_name,
        azure_ai_model_family=family_raw,  # type: ignore[arg-type]
        azure_playwright_workspace_mcp_url=os.getenv("AZURE_PLAYWRIGHT_WORKSPACE_MCP_URL") or None,
        azure_playwright_region=os.getenv("AZURE_PLAYWRIGHT_REGION") or None,
        azure_playwright_workspace_id=os.getenv("AZURE_PLAYWRIGHT_WORKSPACE_ID") or None,
        playwright_service_access_token=access_token,
        runs_root=Path(os.getenv("AB_RUNS_ROOT", "./runs")),
        default_num_personas=int(os.getenv("AB_DEFAULT_NUM_PERSONAS", "4")),
        max_concurrency=int(os.getenv("AB_MAX_CONCURRENCY", "2")),
        persona_recursion_limit=int(os.getenv("AB_PERSONA_RECURSION_LIMIT", "45")),
        mcp_tool_timeout_seconds=float(os.getenv("AB_MCP_TOOL_TIMEOUT_SECONDS", "90")),
        persona_timeout_seconds=float(os.getenv("AB_PERSONA_TIMEOUT_SECONDS", "360")),
    )


def create_azure_credential() -> DefaultAzureCredential:
    """Create a Microsoft Entra ID credential (uses `az login` locally or Managed Identity)."""
    return DefaultAzureCredential()


def create_foundry_chat_model(
    settings: Settings,
    credential: DefaultAzureCredential | None = None,
    *,
    temperature: float = 0.2,
) -> BaseChatModel:
    """Instantiate an Azure AI Foundry chat model authenticated via Microsoft Entra ID."""
    cred = credential or create_azure_credential()
    if settings.azure_ai_model_family == "anthropic":
        return AzureAIAnthropicChatModel(
            model=settings.azure_ai_model_deployment_name,
            project_endpoint=settings.azure_ai_project_endpoint,
            credential=cred,
            temperature=temperature,
        )
    return AzureAIOpenAIApiChatModel(
        model=settings.azure_ai_model_deployment_name,
        project_endpoint=settings.azure_ai_project_endpoint,
        credential=cred,
        temperature=temperature,
    )
