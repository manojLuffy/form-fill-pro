import React, { useState } from "react";
import { Input, Button } from "@/common/components";
import { CheckCircle, XCircle } from "lucide-react";

interface UrlMatchTesterProps {
  pattern: string;
}

export const UrlMatchTester: React.FC<UrlMatchTesterProps> = ({ pattern }) => {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<boolean | null>(null);

  const handleTest = () => {
    if (!pattern || !url) {
      setResult(null);
      return;
    }
    try {
      const re = new RegExp(pattern, "i");
      setResult(re.test(url));
    } catch {
      setResult(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Input
            label="Test URL"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setResult(null);
            }}
            placeholder="https://example.com/page"
          />
        </div>
        <Button variant="secondary" size="sm" onClick={handleTest} className="mb-px">
          Test
        </Button>
      </div>
      {result !== null && (
        <div className="flex items-center gap-1.5 text-sm">
          {result ? (
            <>
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span className="text-green-700 dark:text-green-400">Matches</span>
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4 text-red-500" />
              <span className="text-red-700 dark:text-red-400">No match</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
