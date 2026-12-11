<?php

declare(strict_types=1);

namespace OCA\VideoEditor;

use OCP\Files\File;
use OCP\IRequest;
use TheFox\Utilities\Leb128;

class DataUtil {
	public static function getUpdateFromRequest(IRequest $request): string {
		$length = intval($request->getHeader('content-length'));
		if ($length === 0) {
			throw new Exception('Non zero Content-Length header is required', Http::STATUS_LENGTH_REQUIRED);
		}

		if ($length > 1024 * 1024) {
			throw new Exception('Update is too large', Http::STATUS_REQUEST_ENTITY_TOO_LARGE);
		}

		$update = stream_get_contents($request->put, $length);

		if (strlen($update) !== $length) {
			throw new Exception('Incorrect Content-Length', Http::BAD_REQUEST);
		}

		return $update;
	}

	public static function writeUpdateToFile(string $update, File $file): void {
		$varIntLength = Leb128::uencode(strlen($update));
		$stream = $file->fopen('a');

		fwrite($stream, $varIntLength);
		fwrite($stream, $update);
		fclose($stream);
	}
}
