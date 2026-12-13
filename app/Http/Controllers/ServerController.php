<?php

declare(strict_types=1);

namespace Kami\Cocktail\Http\Controllers;

use Throwable;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use OpenApi\Attributes as OAT;
use Laravel\Scout\EngineManager;
use Illuminate\Http\JsonResponse;
use Kami\Cocktail\OpenAPI as BAO;
use Illuminate\Support\Facades\App;
use Kami\Cocktail\GenAI\AiProviders;
use Illuminate\Support\Facades\Storage;
use Kami\Cocktail\Services\VersionCheckService;
use Kami\Cocktail\Services\Image\StarterMediaCatalogService;

class ServerController extends Controller
{
    #[OAT\Get(path: '/server/version', tags: ['Server'], operationId: 'showServerVersion', description: 'Show server status and information', summary: 'Show information', security: [[]])]
    #[BAO\SuccessfulResponse(content: [
        new BAO\WrapObjectWithData(BAO\Schemas\ServerVersion::class),
    ])]
    public function version(VersionCheckService $versionCheckService): JsonResponse
    {
        $searchHost = null;
        $searchVersion = null;
        if (config('scout.driver') === 'meilisearch') {
            /** @var \Meilisearch\Client */
            $meilisearch = resolve(EngineManager::class)->engine();

            $searchHost = config('scout.meilisearch.host');
            $searchVersion = $meilisearch->version()['pkgVersion'];
        }

        $githubReleaseVersion = $versionCheckService->getLatestVersion();

        $latestCatalogVersion = null;
        try {
            $latestCatalogVersion = resolve(StarterMediaCatalogService::class)->releaseVersion(Storage::disk('data-files'));
        } catch (Throwable) {
            // Catalog release manifest is not available on this instance
        }

        return response()->json([
            'data' => [
                'version' => config('bar-assistant.version'),
                'latest_version' => $githubReleaseVersion,
                'is_latest' => $versionCheckService->isLatest($githubReleaseVersion, config('bar-assistant.version')),
                'latest_catalog_version' => $latestCatalogVersion,
                'type' => config('app.env'),
                'search_host' => $searchHost,
                'search_version' => $searchVersion,
                'is_password_login_enabled' => config('bar-assistant.enable_password_login') === true,
                'is_ai_enabled' => AiProviders::isEnabled(AiProviders::FEATURE_TEXT),
                'is_ai_image_enabled' => AiProviders::isEnabled(AiProviders::FEATURE_IMAGES),
                'is_ai_classification_enabled' => AiProviders::isEnabled(AiProviders::FEATURE_CLASSIFICATION),
            ]
        ]);
    }

    public function remoteConfig(Request $request): JsonResponse|Response
    {
        if ($request->headers->has('CF-Connecting-IP') || $request->headers->has('CF-Ray')) {
            abort(403, 'Remote config provisioning is only available on the local network.');
        }

        $ip = $request->ip();
        if (!is_string($ip) || filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false) {
            abort(403, 'Remote config provisioning is only available on the local network.');
        }

        /** @var array{remote_url?: mixed, cf_client_id?: mixed, cf_client_secret?: mixed} $cfg */
        $cfg = config('bar-assistant.mobile_remote', []);
        $remoteUrl = trim((string) ($cfg['remote_url'] ?? ''));

        if ($remoteUrl === '') {
            return response()->noContent();
        }

        return response()
            ->json([
                'data' => [
                    'remote_url' => $remoteUrl,
                    'cf_client_id' => trim((string) ($cfg['cf_client_id'] ?? '')),
                    'cf_client_secret' => trim((string) ($cfg['cf_client_secret'] ?? '')),
                ],
            ])
            ->header('Cache-Control', 'no-store');
    }

    public function openApi(): Response
    {
        $spec = file_get_contents(base_path('docs/openapi-generated.yaml'));
        if ($spec === false) {
            abort(404);
        }

        if (!App::environment('production')) {
            $spec = str_replace('{{VERSION}}', 'develop', $spec);
        }

        if (request()->getHost() === 'api.barassistant.app') {
            $spec = str_replace('{{VERSION}}', 'cloud', $spec);
        }

        return response(
            $spec,
            200,
            ['Content-Type' => 'application/x-yaml']
        );
    }
}
